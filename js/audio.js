/**
 * Blind Gomoku（盲五子棋）Web Audio 音效合成器
 * 零外部音檔依賴，支援 iOS Safari 首次觸控自動解鎖 AudioContext（確保電腦非同步落子也能發聲）
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BlindGomoku = root.BlindGomoku || {};
    root.BlindGomoku.Audio = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function SoundEffects() {
    this.ctx = null;
    this.muted = false;
    this.unlocked = false;
    this._bindIosUnlock();
  }

  SoundEffects.prototype._bindIosUnlock = function () {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    var self = this;

    function unlock() {
      if (self.unlocked) return;
      var ctx = self._ensureContext();
      if (!ctx) return;

      try {
        // 播放 1 frame 極短無聲 buffer 解鎖 iOS WebKit AudioContext
        var buffer = ctx.createBuffer(1, 1, 22050);
        var source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        if (source.start) {
          source.start(0);
        }
        if (ctx.state === 'running') {
          self.unlocked = true;
        }
      } catch (e) {
        // 忽略瀏覽器限制例外
      }

      if (self.unlocked) {
        document.removeEventListener('touchstart', unlock, true);
        document.removeEventListener('touchend', unlock, true);
        document.removeEventListener('pointerdown', unlock, true);
        document.removeEventListener('click', unlock, true);
      }
    }

    document.addEventListener('touchstart', unlock, true);
    document.addEventListener('touchend', unlock, true);
    document.addEventListener('pointerdown', unlock, true);
    document.addEventListener('click', unlock, true);
  };

  SoundEffects.prototype._ensureContext = function () {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      var AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(function () {});
    }
    return this.ctx;
  };

  SoundEffects.prototype.toggleMute = function () {
    this.muted = !this.muted;
    if (!this.muted) {
      this._ensureContext();
    }
    return this.muted;
  };

  // 清脆溫潤的玉石／寶石落子音效
  SoundEffects.prototype.playPlace = function (isComputer) {
    var ctx = this._ensureContext();
    if (!ctx) return;

    var now = ctx.currentTime;
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();

    osc.type = 'triangle';
    var baseFreq = isComputer ? 290 : 350;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.085);

    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  };

  // 切換棋子顏色的細緻水晶點擊聲
  SoundEffects.prototype.playSelectColor = function (colorIndex) {
    var ctx = this._ensureContext();
    if (!ctx) return;

    var scale = [523.25, 587.33, 659.25, 698.46, 783.99, 880.0, 987.77];
    var freq = scale[colorIndex % scale.length] || 660;
    var now = ctx.currentTime;

    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  };

  // 瞄準移動準星的極輕微刻度回饋聲
  SoundEffects.prototype.playTick = function () {
    var ctx = this._ensureContext();
    if (!ctx) return;

    var now = ctx.currentTime;
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(820, now);

    gain.gain.setValueAtTime(0.025, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.035);
  };

  // 勝負揭曉戲劇性低沉和弦
  SoundEffects.prototype.playWin = function (didHumanWin) {
    var ctx = this._ensureContext();
    if (!ctx) return;

    var notes = didHumanWin ? [261.63, 329.63, 392.0, 523.25] : [293.66, 349.23, 440.0, 220.0];
    var now = ctx.currentTime;

    notes.forEach(function (freq, idx) {
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = 'sine';
      var start = now + idx * 0.09;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.12, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.6);
    });
  };

  return new SoundEffects();
});
