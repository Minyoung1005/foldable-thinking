// Input contract example for four analog sensors or potentiometers.
// Replace readAngle() with your calibrated hinge sensor conversion.
// 180 degrees = flat/open, 0 = closed. USB serial uses NDJSON at 115200 baud.
// This sketch does not infer which faces touch. Send separate contact events
// from actual contact sensors, or confirm contact in the simulator.
const int sensorPins[] = {A0, A1, A2, A3};
int previousAngles[] = {-1000, -1000, -1000, -1000};

int readAngle(int pin) {
  // EXAMPLE ONLY: calibrate analog endpoints for your particular hardware.
  return constrain(map(analogRead(pin), 0, 1023, 0, 180), 0, 180);
}
void setup() { Serial.begin(115200); }
void loop() {
  for (int i = 0; i < 4; i++) {
    int angle = readAngle(sensorPins[i]);
    if (abs(angle - previousAngles[i]) >= 5) {
      Serial.print("{\"type\":\"angle\",\"fragmentId\":\"F");
      Serial.print(i + 1);
      Serial.print("\",\"angle\":");
      Serial.print(angle);
      Serial.println("}");
      previousAngles[i] = angle;
    }
  }
  delay(100);
}
