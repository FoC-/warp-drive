/*
 * The tiny WebGL2 player inside every exported Warp Drive page.
 *
 * This file is NOT imported as a module: it is read as text (`?raw`) and pasted into the exported
 * page, so it must stay self-contained (no imports, no outside names) and work offline. It mirrors the
 * app's own player: the Shadertoy uniforms iTime / iResolution / iMouse, the pointer rules of
 * src/renderer/mouse.js (hover moves it, press sets the click position, only the first finger counts)
 * and the buffer size rules of src/renderer/quality.js. standalone.test.js checks that they agree.
 *
 * Inputs: <script type="application/json" id="warp-data"> with { vertex, fragment }, and the elements
 * #view (canvas), #problem (message box), #pause (button).
 */
(function () {
  "use strict";

  var MAX_DPR = 2;
  var data = JSON.parse(document.getElementById("warp-data").textContent);
  var canvas = document.getElementById("view");
  var problem = document.getElementById("problem");
  var pauseButton = document.getElementById("pause");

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
      if (paused) draw();
    };
  }
  ["pointerdown", "pointermove", "pointerup", "pointercancel"].forEach(function (type) {
    canvas.addEventListener(type, onPointer(type));
  });

  // ---- GL setup (rebuilt after a lost context) ----
  var program = null;
  var uniforms = null;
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
    };
    gl.bindVertexArray(gl.createVertexArray()); // attribute-less draw still needs a VAO in WebGL2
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
      if (paused) draw(); // resizing clears the picture
    }
  }

  function draw() {
    if (!program || gl.isContextLost()) return;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(program);
    if (!mouse.touched) {
      mouse.x = canvas.width / 2; // park an untouched mouse in the middle, like the app does
      mouse.y = canvas.height / 2;
    }
    gl.uniform1f(uniforms.time, elapsed);
    gl.uniform3f(uniforms.resolution, canvas.width, canvas.height, 1);
    gl.uniform4f(uniforms.mouse, mouse.x, mouse.y, mouse.z, mouse.w);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function frame(now) {
    // Skip the time spent paused or in a hidden tab, and never jump more than a tenth of a second.
    elapsed += last === null ? 0 : Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    draw();
    rafId = requestAnimationFrame(frame);
  }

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
    if (paused) draw();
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
