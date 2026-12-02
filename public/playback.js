// Cancellable, pause-aware sequencing. A pending model request may finish while
// paused, but no following action is allowed to begin until playback resumes.
export class Playback {
 constructor({steps,execute,onChange=()=>{},onComplete=async()=>{}}){this.steps=steps;this.execute=execute;this.onChange=onChange;this.onComplete=onComplete;this.index=0;this.status='ready';this.error=null;this.controller=new AbortController();this.waiters=[];this.task=null;}
 get active(){return ['running','paused','error'].includes(this.status);}
 notify(){this.onChange(this);}
 abortCheck(){if(this.controller.signal.aborted)throw new DOMException('Playback stopped','AbortError');}
 async checkpoint(){this.abortCheck();while(this.status==='paused'){await new Promise(resolve=>this.waiters.push(resolve));this.abortCheck();}this.abortCheck();}
 async wait(ms){let left=ms;while(left>0){await this.checkpoint();const start=performance.now();await new Promise(r=>setTimeout(r,Math.min(40,left)));if(this.status!=='paused')left-=performance.now()-start;}await this.checkpoint();}
 pause(){if(this.status==='running'){this.status='paused';this.notify();}}
 resume(){if(this.status==='paused'){this.status='running';this.waiters.splice(0).forEach(r=>r());this.notify();}}
 stop(){this.controller.abort();this.status='stopped';this.waiters.splice(0).forEach(r=>r());this.notify();}
 play(){if(this.task)return this.task;if(this.status==='complete'||this.status==='stopped')return Promise.resolve();this.status='running';this.error=null;this.notify();this.task=this.loop().finally(()=>{this.task=null;});return this.task;}
 async loop(){
  try{
   while(this.index<this.steps.length){await this.checkpoint();this.notify();await this.execute(this.steps[this.index],this);await this.checkpoint();this.index++;}
   await this.checkpoint();await this.onComplete();this.abortCheck();this.status='complete';this.notify();
  }catch(e){if(e.name==='AbortError'||this.controller.signal.aborted)return;this.error=e.message;this.status='error';this.notify();}
 }
}
