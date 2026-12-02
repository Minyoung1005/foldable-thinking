#!/usr/bin/env python3
"""Read NDJSON sensor events from Arduino USB serial or stdin; forward to Foldable Thinking.
No third-party packages are needed on Linux/macOS. Keep the server bound to loopback.
FOLD_EVENT_TOKEN=<record token> python3 scripts/serial-bridge.py --record UUID --device /dev/ttyACM0
For a simulator: omit --device and pipe newline-delimited JSON into stdin.
"""
import argparse, json, os, sys, time, uuid, urllib.request, urllib.error

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url',default='http://127.0.0.1:3017')
    parser.add_argument('--record',required=True)
    parser.add_argument('--device',help='USB serial path; omit to read stdin')
    parser.add_argument('--baud',type=int,default=115200)
    parser.add_argument('--conductivity',action='store_true',help='Forward raw wire-pair readings to the configured sensor adapter')
    args=parser.parse_args()
    token=os.environ.get('FOLD_EVENT_TOKEN')
    if not token: parser.error('Set FOLD_EVENT_TOKEN to the token shown in Connect an input.')
    if args.device:
        import termios
        speed=getattr(termios,'B'+str(args.baud),None)
        if speed is None:parser.error('Unsupported baud rate.')
        fd=os.open(args.device,os.O_RDWR|os.O_NOCTTY)
        attrs=termios.tcgetattr(fd)
        attrs[0]=termios.IGNPAR;attrs[1]=0;attrs[2]=termios.CS8|termios.CREAD|termios.CLOCAL;attrs[3]=0
        attrs[4]=speed;attrs[5]=speed;attrs[6][termios.VMIN]=1;attrs[6][termios.VTIME]=0
        termios.tcsetattr(fd,termios.TCSANOW,attrs)
        source=os.fdopen(fd,'rb',buffering=0)
    else: source=sys.stdin.buffer
    endpoint=args.url.rstrip('/')+'/api/studio/records/'+args.record+('/sensor/samples' if args.conductivity else '/events')
    print('Listening for fold events. Ctrl-C to stop.',file=sys.stderr)
    while True:
        line=source.readline(4097)
        if not line:break
        if len(line)>4096:
            while line and not line.endswith(b'\n'):line=source.readline(4097)
            print('Skipped oversized input line.',file=sys.stderr);continue
        try:
            event=json.loads(line)
            if not isinstance(event,dict):raise ValueError('Event must be an object.')
            event.setdefault('source','arduino' if args.device else 'stdin-simulator')
            if args.conductivity:event.setdefault('sampleId',str(uuid.uuid4()))
            event.setdefault('eventId',str(uuid.uuid4()))
            if not isinstance(event['eventId'],str):raise ValueError('eventId must be a string.')
            payload=json.dumps({'samples':[event]} if args.conductivity else event).encode()
            for attempt in range(3):
                try:
                    req=urllib.request.Request(endpoint,data=payload,headers={'Content-Type':'application/json','X-Fold-Token':token},method='POST')
                    with urllib.request.urlopen(req,timeout=10) as response: receipt=json.load(response)['receipt']
                    print(json.dumps({'eventId':event['eventId'],'accepted':True,'duplicate':receipt.get('duplicate',receipt.get('duplicates',0)>0)}),flush=True)
                    break
                except urllib.error.HTTPError as exc:
                    if exc.code<500:
                        print('Event rejected: '+exc.read().decode()[:300],file=sys.stderr);break
                    if attempt==2:raise
                    time.sleep(.25*(2**attempt))
                except urllib.error.URLError:
                    if attempt==2:raise
                    time.sleep(.25*(2**attempt))
        except (ValueError,urllib.error.URLError,OSError) as exc:print('Input error: '+str(exc),file=sys.stderr)

if __name__=='__main__':
    try:main()
    except KeyboardInterrupt:pass
