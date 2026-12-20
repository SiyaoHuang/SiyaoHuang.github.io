/* Precision aiming works with a captured mouse, an ordinary trackpad, or
   a touch drag. A selected stroke is immutable until the contact frame. */
Chord.Focus = (() => {
  const { Vector2 } = THREE;
  function create(camera, canvas, { commit, onEnter, allowed }) {
    const hud = document.querySelector("#guide"),
      ctx = hud.getContext("2d");
    let center = new Vector2(innerWidth / 2, innerHeight / 2),
      start = null,
      angle = 0;
    let pointer = null,
      active = false,
      latched = false;
    let heldByKey = false,
      guideVisible = false,
      ratio = 1,
      quiet = false;

    function resize() {
      ratio = Math.min(window.devicePixelRatio, 2);
      hud.width = Math.round(innerWidth * ratio);
      hud.height = Math.round(innerHeight * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      center.set(innerWidth / 2, innerHeight / 2);
      start = null;
      pointer = null;
      quiet = false;
    }
    resize();
    addEventListener("resize", resize);
    function enter() {
      if (active || !allowed()) return;
      onEnter();
      angle = 0;
      active = true;
      quiet = false;
      document.body.classList.add("aiming");
      center.set(innerWidth / 2, innerHeight / 2);
    }
    function end() {
      active = false;
      latched = false;
      heldByKey = false;
      start = null;
      pointer = null;
      document.body.classList.remove("aiming");
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      guideVisible = false;
    }
    function toggle() {
      if (active) end();
      else {
        latched = true;
        enter();
      }
    }
    function key(down) {
      heldByKey = down;
      if (down) enter();
      else if (!latched && !start) end();
    }
    function aim(e) {
      if (!active) return false;
      if (pointer !== null && pointer !== (e.pointerId ?? 1)) return true;
      quiet = false;
      if (document.pointerLockElement) {
        center.x = THREE.MathUtils.clamp(center.x + e.movementX, 1, innerWidth - 1);
        center.y = THREE.MathUtils.clamp(center.y + e.movementY, 1, innerHeight - 1);
      } else
        center.set(
          THREE.MathUtils.clamp(e.clientX, 1, innerWidth - 1),
          THREE.MathUtils.clamp(e.clientY, 1, innerHeight - 1),
        );
      return true;
    }
    function down(e) {
      if (!active) return false;
      if (pointer !== null) return true;
      if (!document.pointerLockElement) {
        aim(e);
        if (e.pointerId != null) canvas.setPointerCapture(e.pointerId);
      }
      start = center.clone();
      pointer = e.pointerId ?? 1;
      return true;
    }
    function stroke() {
      if (start && start.distanceTo(center) > 8)
        return new Chord.Section.Stroke(camera, innerWidth, innerHeight, start, center, true);
      const size = Math.min(185, innerWidth * 0.23);
      const delta = new Vector2(Math.cos(angle) * size, Math.sin(angle) * size);
      const p = start || center;
      return new Chord.Section.Stroke(
        camera,
        innerWidth,
        innerHeight,
        p.clone().sub(delta),
        p.clone().add(delta),
        true,
      );
    }
    function up(e) {
      if (!active || (e.pointerId ?? 1) !== pointer || !start) return false;
      if (!document.pointerLockElement) aim(e);
      const path = stroke();
      angle = Math.atan2(path.dir.y, path.dir.x);
      pointer = null;
      start = null;
      quiet = true;
      commit(path);
      if (!latched && !heldByKey) end();
      return true;
    }
    function wheel(e) {
      if (!active) return false;
      e.preventDefault();
      angle += e.deltaY * 0.006;
      quiet = false;
      return true;
    }
    function update(dt, occupied) {
      if (!active || occupied || (quiet && !start)) {
        if (guideVisible) {
          ctx.clearRect(0, 0, innerWidth, innerHeight);
          guideVisible = false;
        }
        return;
      }
      guideVisible = true;
      const line = stroke(),
        length = line.span;
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      ctx.save();
      ctx.translate(line.mid.x, line.mid.y);
      ctx.rotate(Math.atan2(line.dir.y, line.dir.x));
      function rule(start, end, y, width, col) {
        ctx.beginPath();
        ctx.strokeStyle = col;
        ctx.lineWidth = width;
        ctx.moveTo(start, y);
        ctx.lineTo(end, y);
        ctx.stroke();
      }
      const w = 0.5 * length,
        fade = ctx.createLinearGradient(-w - 125, 0, w + 125, 0);
      fade.addColorStop(0, "#66cbff00");
      fade.addColorStop(0.28, "#68d4ffbb");
      fade.addColorStop(0.72, "#68d4ffbb");
      fade.addColorStop(1, "#66cbff00");
      ctx.shadowColor = "#1477c4";
      ctx.shadowBlur = 9;
      rule(-w - 125, w + 125, 0, 4, fade);
      rule(-w, w, 0, 3, "#041833aa");
      rule(-w, w, 0, 1.25, start ? "#ffffff" : "#e0fbff");
      ctx.shadowBlur = 0;
      ctx.strokeStyle = "#eaffff";
      ctx.lineWidth = 1;
      for (const k of [-1, 0, 1]) {
        ctx.beginPath();
        ctx.moveTo(k * w - 4, 0);
        ctx.lineTo(k * w, -4);
        ctx.lineTo(k * w + 4, 0);
        ctx.lineTo(k * w, 4);
        ctx.closePath();
        ctx.fillStyle = k ? "#1388c5" : "#ffffff";
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
    return {
      toggle,
      end,
      key,
      aim,
      down,
      up,
      wheel,
      update,
      strike() {
        if (active && !start) {
          quiet = true;
          commit(stroke());
        }
      },
      get active() {
        return active;
      },
      get drawing() {
        return !!start;
      },
      cancel() {
        start = null;
        pointer = null;
      },
    };
  }
  return { create };
})();
