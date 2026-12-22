/** A value that moves like a mass on a spring. Retarget it at any time. */
export class Spring {
  value: number;
  target: number;
  velocity = 0;
  private omega: number;
  private damping: number;

  /**
   * @param response seconds for one undamped swing; lower is snappier
   * @param damping 1 settles without overshoot, below 1 bounces
   */
  constructor(value: number, response = 0.35, damping = 0.82) {
    this.value = this.target = value;
    this.omega = (2 * Math.PI) / response;
    this.damping = damping;
  }

  jump(value: number): void {
    this.value = this.target = value;
    this.velocity = 0;
  }

  get settled(): boolean {
    return this.value === this.target && this.velocity === 0;
  }

  step(seconds: number): void {
    if (this.settled) return;
    // Small fixed steps keep it stable when the TV drops frames.
    const steps = Math.max(1, Math.ceil(seconds / 0.004));
    const dt = seconds / steps;
    for (let i = 0; i < steps; i++) {
      const pull = -this.omega * this.omega * (this.value - this.target);
      const drag = -2 * this.damping * this.omega * this.velocity;
      this.velocity += (pull + drag) * dt;
      this.value += this.velocity * dt;
    }
    if (Math.abs(this.value - this.target) < 0.0005 && Math.abs(this.velocity) < 0.005) {
      this.jump(this.target);
    }
  }
}
