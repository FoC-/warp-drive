/*
 * The tiny WebGL2 player inside every exported Warp Drive page.
 *
 * This file is NOT imported as a module: it is read as text (`?raw`) and pasted into the exported
 * page, so it must stay self-contained (no imports, no outside names) and work offline. It mirrors the
 * app's own player: the Shadertoy uniforms iTime / iResolution / iMouse, the pointer rules of
 * src/renderer/mouse.js (hover moves it, press sets the click position, only the first finger counts)
 * and the buffer size rules of src/renderer/quality.js. standalone.test.js checks that they agree.
 *
 * Inputs: <script type="application/json" id="warp-data"> with { vertex, fragment, audio, feedback }, and the elements
 * #view (canvas), #problem (message box), #pause (button), #mic (button, only used when audio is true).
 *
 * Sound: shaders with sound blocks read the uniform iAudio (loudness, bass, middle, treble). The page plays a
 * "demo beat" until the visitor presses the microphone button; sound is analysed on the device and never
 * stored or sent. The maths mirror src/audio/analysis.js (kept short here on purpose).
 *
 * Trails: shaders that read iPrev (the previous frame) are drawn into a ping-pong pair of textures and the newest one
 * is copied to the canvas, exactly like src/renderer/feedback.js does in the app. That part sits between the two
 * feedback marker comments further down, and src/export/standalone.js cuts it out of pages that do not need it. The targets are RGBA16F when the card can render to them (else RGBA8 with a 1/255 fade floor); they are
 * cleared when created and on every resize; drawing again while paused never advances them.
 */
(function () {
  "use strict";

  var MAX_DPR = 2;
  var data = JSON.parse(document.getElementById("warp-data").textContent);
  var canvas = document.getElementById("view");
  var problem = document.getElementById("problem");
  var pauseButton = document.getElementById("pause");
  var micButton = document.getElementById("mic");

  function showProblem(message) {
    problem.textContent = message;
    problem.hidden = false;
  }

  var gl = canvas.getContext("webgl2", { antialias: false });
  if (!gl) {
    pauseButton.hidden = true;
    showProblem(
      "This page needs WebGL2, and your browser doesn't have it. " +
        "Try a recent Chrome, Edge, Firefox or Safari, and make sure hardware acceleration is on."
    );
    return;
  }

  // ---- mouse (same rules as src/renderer/mouse.js) ----
  var mouse = { x: 0, y: 0, z: 0, w: 0, touched: false };
  var pressedBy = null;

  function toCanvas(e) {
    var rect = canvas.getBoundingClientRect();
    var sx = rect.width ? canvas.width / rect.width : 1;
    var sy = rect.height ? canvas.height / rect.height : 1;
    return { x: (e.clientX - rect.left) * sx, y: canvas.height - (e.clientY - rect.top) * sy };
  }
  function onPointer(type) {
    return function (e) {
      if (!e.isPrimary) return;
      var p = toCanvas(e);
      if (type === "pointerdown") {
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch {
          // not an active pointer: hovering still works
        }
        pressedBy = e.pointerId;
        mouse.touched = true;
        mouse.x = p.x;
        mouse.y = p.y;
        mouse.z = Math.abs(p.x) || 1e-6;
        mouse.w = Math.abs(p.y) || 1e-6;
      } else if (type === "pointermove") {
        mouse.touched = true;
        mouse.x = p.x;
        mouse.y = p.y;
      } else if (pressedBy === e.pointerId) {
        pressedBy = null;
        mouse.z = -Math.abs(mouse.z);
        mouse.w = -Math.abs(mouse.w);
      }
      if (paused) draw(false);
    };
  }
  ["pointerdown", "pointermove", "pointerup", "pointercancel"].forEach(function (type) {
    canvas.addEventListener(type, onPointer(type));
  });

  // ---- sound (mirrors src/audio/analysis.js) ----
  var mic = null; // { stream, context, analyser, data } while the microphone is on
  var smoothed = [0, 0, 0, 0];
  var lastAudio = 0;

  function clamp01(x) {
    return x < 0 ? 0 : x > 1 ? 1 : x;
  }
  function frac(x) {
    return x - Math.floor(x);
  }
  function demoBeat(t) {
    var bass = clamp01(0.08 + 0.92 * Math.exp(-frac(t * 2) * 7));
    var mid = clamp01(0.12 + 0.5 * Math.exp(-frac(t + 0.5) * 6) + 0.12 * Math.sin(t * 1.7));
    var treble = clamp01(0.06 + 0.7 * Math.exp(-frac(t * 4 + 0.5) * 12));
    return [clamp01(bass * 0.5 + mid * 0.35 + treble * 0.15), bass, mid, treble];
  }
  function band(data, binHz, lo, hi, gain) {
    var first = Math.max(0, Math.floor(lo / binHz));
    var last = Math.min(data.length - 1, Math.max(first, Math.ceil(hi / binHz)));
    var sum = 0;
    for (var i = first; i <= last; i++) sum += data[i];
    return clamp01((sum / (last - first + 1) / 255) * gain);
  }
  function readAudio(t) {
    if (!mic) return demoBeat(t);
    mic.analyser.getByteFrequencyData(mic.data);
    var binHz = mic.context.sampleRate / mic.analyser.fftSize;
    var bass = band(mic.data, binHz, 20, 250, 1.0);
    var mid = band(mic.data, binHz, 250, 2000, 1.3);
    var treble = band(mic.data, binHz, 2000, 8000, 1.8);
    var next = [clamp01(bass * 0.5 + mid * 0.35 + treble * 0.15), bass, mid, treble];
    var now = performance.now();
    var dt = lastAudio ? Math.min(0.25, (now - lastAudio) / 1000) : 1;
    lastAudio = now;
    for (var i = 0; i < 4; i++) {
      var tau = next[i] > smoothed[i] ? 0.04 : 0.3;
      smoothed[i] += (next[i] - smoothed[i]) * (1 - Math.exp(-dt / tau));
    }
    return smoothed;
  }
  function setMicLabel(text) {
    micButton.querySelector("span").textContent = text;
  }
  function stopMic() {
    if (!mic) return;
    var m = mic;
    mic = null;
    m.stream.getTracks().forEach(function (track) {
      track.stop();
    });
    try {
      m.context.close();
    } catch {
      // already closed
    }
    micButton.setAttribute("aria-pressed", "false");
    setMicLabel("🎤 Turn on microphone (demo beat plays)");
  }
  function startMic() {
    var devices = navigator.mediaDevices;
    var Context = window.AudioContext || window.webkitAudioContext;
    if (!devices || !devices.getUserMedia || !Context) {
      setMicLabel("🎤 No microphone here (demo beat plays)");
      return;
    }
    devices
      .getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } })
      .then(function (stream) {
        var context = new Context();
        var analyser = context.createAnalyser();
        analyser.fftSize = 512;
        analyser.smoothingTimeConstant = 0.5;
        context.createMediaStreamSource(stream).connect(analyser);
        mic = {
          stream: stream,
          context: context,
          analyser: analyser,
          data: new Uint8Array(analyser.frequencyBinCount),
        };
        lastAudio = 0;
        micButton.setAttribute("aria-pressed", "true");
        setMicLabel("🎤 Microphone on");
        if (context.resume) context.resume();
      })
      .catch(function () {
        setMicLabel("🎤 Microphone blocked (demo beat plays)");
      });
  }
  if (data.audio && micButton) {
    micButton.hidden = false;
    micButton.addEventListener("click", function () {
      if (mic) stopMic();
      else startMic();
    });
    window.addEventListener("pagehide", stopMic);
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) stopMic();
    });
  }

  // ---- GL setup (rebuilt after a lost context) ----
  var program = null;
  var uniforms = null;
  var fb = null; // the trails ping-pong buffers, only for shaders that read iPrev
  var delta = 0; // seconds since the previous frame, never more than a tenth
  var elapsed = 0;
  var paused = false;
  var rafId = 0;
  var last = null;

  function compile(type, source) {
    var shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
    var log = gl.getShaderInfoLog(shader) || "unknown error";
    gl.deleteShader(shader);
    throw new Error(log);
  }

  function setup() {
    try {
      var vs = compile(gl.VERTEX_SHADER, data.vertex);
      var fs = compile(gl.FRAGMENT_SHADER, data.fragment);
      program = gl.createProgram();
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.linkProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    } catch (err) {
      program = null;
      pauseButton.hidden = true;
      showProblem("The shader could not start: " + (err && err.message ? err.message : err));
      return false;
    }
    uniforms = {
      time: gl.getUniformLocation(program, "iTime"),
      resolution: gl.getUniformLocation(program, "iResolution"),
      mouse: gl.getUniformLocation(program, "iMouse"),
      audio: gl.getUniformLocation(program, "iAudio"),
      delta: gl.getUniformLocation(program, "iTimeDelta"),
      prev: gl.getUniformLocation(program, "iPrev"),
      prevBias: gl.getUniformLocation(program, "iPrevBias"),
    };
    gl.bindVertexArray(gl.createVertexArray()); // attribute-less draw still needs a VAO in WebGL2
    fb = data.feedback && typeof createFeedback === "function" ? createFeedback() : null;
    return true;
  }

  function resize() {
    var rect = canvas.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    var width = Math.max(1, Math.round(rect.width * dpr));
    var height = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      if (paused) draw(false); // resizing clears the picture
    }
  }

  // The shader's own pass: set the uniforms and draw into whatever is bound.
  function drawScene(dt) {
    gl.useProgram(program);
    if (!mouse.touched) {
      mouse.x = canvas.width / 2; // park an untouched mouse in the middle, like the app does
      mouse.y = canvas.height / 2;
    }
    gl.uniform1f(uniforms.time, elapsed);
    gl.uniform3f(uniforms.resolution, canvas.width, canvas.height, 1);
    gl.uniform4f(uniforms.mouse, mouse.x, mouse.y, mouse.z, mouse.w);
    if (uniforms.audio) {
      var a = readAudio(elapsed);
      gl.uniform4f(uniforms.audio, a[0], a[1], a[2], a[3]);
    }
    if (uniforms.delta) gl.uniform1f(uniforms.delta, dt);
    if (fb) {
      if (uniforms.prev) gl.uniform1i(uniforms.prev, 0); // the previous frame is on texture unit 0
      if (uniforms.prevBias) gl.uniform1f(uniforms.prevBias, fb.bias);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // advance: run the shader now (a new frame). false: just show what is there (paused repaint, mouse, resize).
  function draw(advance) {
    if (!program || gl.isContextLost()) return;
    if (fb) {
      fb.draw(advance !== false, drawScene);
      return;
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
    drawScene(delta);
  }

  function frame(now) {
    // Skip the time spent paused or in a hidden tab, and never jump more than a tenth of a second.
    delta = last === null ? 0 : Math.min(0.1, Math.max(0, (now - last) / 1000));
    elapsed += delta;
    last = now;
    draw(true);
    rafId = requestAnimationFrame(frame);
  }

  /* feedback:begin */
  function createFeedback() {
    var textures = [];
    var framebuffers = [];
    var read = 0;
    var width = 0;
    var height = 0;
    var hasFrame = false;
    var blit = null;
    var floatTargets = Boolean(
      gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float")
    );
    var feedback = { bias: 0 };

    function free() {
      textures.forEach(function (t) {
        gl.deleteTexture(t);
      });
      framebuffers.forEach(function (f) {
        gl.deleteFramebuffer(f);
      });
      textures = [];
      framebuffers = [];
    }
    function build(useFloat, w, h) {
      for (var i = 0; i < 2; i++) {
        var texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        if (useFloat) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
        else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        var framebuffer = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
        textures.push(texture);
        framebuffers.push(framebuffer);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          return false;
        }
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      feedback.bias = useFloat ? 0 : 1 / 255; // 8-bit targets: subtract one step per frame so slow fades reach black
      return true;
    }
    function clear() {
      gl.clearColor(0, 0, 0, 0);
      framebuffers.forEach(function (f) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, f);
        gl.clear(gl.COLOR_BUFFER_BIT);
      });
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      read = 0;
      hasFrame = false;
    }
    function allocate(w, h) {
      free();
      if (!(floatTargets && build(true, w, h))) {
        free();
        build(false, w, h);
      }
      width = w;
      height = h;
      clear();
    }
    function blitProgram() {
      if (blit) return blit;
      var vs = compile(gl.VERTEX_SHADER, data.vertex);
      var fs = compile(
        gl.FRAGMENT_SHADER,
        "#version 300 es\nprecision highp float;\nuniform sampler2D uTex;\nout vec4 fragColor;\n" +
          "void main() { fragColor = texelFetch(uTex, ivec2(gl_FragCoord.xy), 0); }\n"
      );
      var p = gl.createProgram();
      gl.attachShader(p, vs);
      gl.attachShader(p, fs);
      gl.linkProgram(p);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      blit = { program: p, tex: gl.getUniformLocation(p, "uTex") };
      return blit;
    }

    feedback.draw = function (advance, drawScene) {
      var w = canvas.width;
      var h = canvas.height;
      var fresh = textures.length === 0 || w !== width || h !== height;
      if (fresh) allocate(w, h);
      if (advance || fresh || !hasFrame) {
        var write = 1 - read;
        gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffers[write]);
        gl.viewport(0, 0, w, h);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, textures[read]);
        drawScene(advance && !fresh ? delta : 0);
        read = write;
        hasFrame = true;
      }
      var b = blitProgram();
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, w, h);
      gl.useProgram(b.program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, textures[read]);
      gl.uniform1i(b.tex, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    return feedback;
  }
  /* feedback:end */

  function sync() {
    var shouldRun = !paused && !document.hidden && program && !gl.isContextLost();
    if (shouldRun && !rafId) {
      last = null;
      rafId = requestAnimationFrame(frame);
    } else if (!shouldRun && rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function setPaused(value) {
    paused = value;
    pauseButton.textContent = paused ? "▶ Play" : "⏸ Pause";
    pauseButton.setAttribute("aria-pressed", String(paused));
    pauseButton.title = paused ? "Play (Space)" : "Pause (Space)";
    sync();
    if (paused) draw(false);
  }

  pauseButton.addEventListener("click", function () {
    setPaused(!paused);
  });
  document.addEventListener("keydown", function (e) {
    // A focused button already reacts to Space itself.
    if ((e.key === " " || e.code === "Space") && !(e.target && e.target.closest && e.target.closest("button, a"))) {
      e.preventDefault();
      setPaused(!paused);
    }
  });
  document.addEventListener("visibilitychange", sync);
  window.addEventListener("resize", resize);
  if (typeof ResizeObserver === "function") new ResizeObserver(resize).observe(canvas);

  canvas.addEventListener("webglcontextlost", function (e) {
    e.preventDefault();
    program = null;
    sync();
  });
  canvas.addEventListener("webglcontextrestored", function () {
    if (setup()) {
      resize();
      sync();
    }
  });

  resize();
  if (setup()) {
    var reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    setPaused(reduce); // reduced motion: start with a still picture; Play is right there
  }
})();
