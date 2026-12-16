const { monitorEventLoopDelay } = require('node:perf_hooks');
const { AudioPlayer } = require('discord-voip');

/**
 * Audio stutter diagnostics. Every 20 ms the voice player sends one audio
 * frame; when the next frame is not ready in time it sends a silence frame
 * instead, which listeners hear as a stutter. We count those per song and
 * record how late the event loop ran, then log a line when a song had gaps.
 */
const SILENCE = Buffer.from([0xf8, 0xff, 0xfe]);
const loop = monitorEventLoopDelay({ resolution: 10 });
loop.enable();

const counters = new WeakMap(); // AudioPlayer -> { frames, silent }

const original = AudioPlayer.prototype._preparePacket;
AudioPlayer.prototype._preparePacket = function (packet, receivers, state) {
  if (state?.status === 'playing') {
    const c = counters.get(this) ?? { frames: 0, silent: 0 };
    c.frames += 1;
    if (packet === SILENCE || packet?.equals?.(SILENCE)) c.silent += 1;
    counters.set(this, c);
  }
  return original.call(this, packet, receivers, state);
};

function report(queue, track, reason) {
  const ap = queue?.dispatcher?.audioPlayer;
  const c = ap && counters.get(ap);
  if (!c || !c.frames) return;
  const pct = (100 * c.silent) / c.frames;
  const lagMax = Math.round(loop.max / 1e6);
  const lagP99 = Math.round(loop.percentile(99) / 1e6);
  const line = `[áudio] ${track?.title ?? '?'} (${reason}): ${c.silent} de ${c.frames} quadros vazios (${pct.toFixed(1)}%) • atraso do processamento p99 ${lagP99} ms, máx ${lagMax} ms`;
  if (c.silent > 0 || process.env.DEBUG_PLAYER) console.log(line);
  counters.set(ap, { frames: 0, silent: 0 });
  loop.reset();
}

function attach(player) {
  player.events.on('playerFinish', (q, t) => report(q, t, 'fim'));
  player.events.on('playerSkip', (q, t) => report(q, t, 'pulada'));
  // Long songs: also report every minute while playing.
  setInterval(() => {
    for (const q of player.nodes.cache.values()) if (q.isPlaying()) report(q, q.currentTrack, 'parcial');
  }, 60_000).unref();
}

module.exports = { attach };
