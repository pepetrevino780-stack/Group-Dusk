// How long the graphics chip itself works on a picture, where the browser tells (Chrome and Edge do). The time between two
// pictures cannot say that: a screen with 60 pictures a second shows 16.7 ms whether the chip is half asleep or at its end.

interface TimerExt {
  TIME_ELAPSED_EXT: number;
  GPU_DISJOINT_EXT: number;
}

export class GpuClock {
  private readonly gl: WebGL2RenderingContext;
  private readonly ext: TimerExt | null;
  private query: WebGLQuery | null = null;
  private asked = false;
  private open = false;
  private skip = 0;
  /** Milliseconds of the last picture that was measured; null: no answer yet, or none to be had. */
  ms: number | null = null;
  /** Counts the answers. */
  answers = 0;

  constructor(gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.gl = gl as WebGL2RenderingContext;
    this.ext = typeof this.gl.createQuery === 'function' ? (gl.getExtension('EXT_disjoint_timer_query_webgl2') as TimerExt | null) : null;
  }

  get works(): boolean {
    return this.ext !== null;
  }

  begin(): void {
    if (!this.ext || this.asked || this.skip-- > 0) return;
    this.query ??= this.gl.createQuery();
    if (!this.query) return;
    this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, this.query);
    this.open = true;
  }

  end(): void {
    if (!this.ext) return;
    if (this.open) {
      this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
      this.open = false;
      this.asked = true;
      return;
    }
    if (!this.asked || !this.query || !this.gl.getQueryParameter(this.query, this.gl.QUERY_RESULT_AVAILABLE)) return;
    if (!this.gl.getParameter(this.ext.GPU_DISJOINT_EXT)) {
      this.ms = (this.gl.getQueryParameter(this.query, this.gl.QUERY_RESULT) as number) / 1e6;
      this.answers++;
    }
    this.asked = false;
    this.skip = 3; // (now and then is enough)
  }
}
