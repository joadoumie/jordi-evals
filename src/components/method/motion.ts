// All timings are in seconds on the figure's own timeline. The underlying
// markup is the complete illustration, including when scripts are disabled.
export function mountFigure(figure: HTMLElement) {
  if (!Element.prototype.animate || !('IntersectionObserver' in window)) return;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const controls = figure.querySelector<HTMLElement>('.transport')!;
  const slider = controls.querySelector('input')!;
  const toggle = controls.querySelector<HTMLButtonElement>('[data-toggle]')!;
  const duration = Number(figure.dataset.duration);
  const tracks: Animation[] = [];

  function track(el: Element, start: number, end: number, frames: Keyframe[], easing = 'ease-in-out') {
    const animation = el.animate(frames, {
      delay: start * 1000, duration: (end - start) * 1000, fill: 'both', easing,
    });
    animation.pause();
    tracks.push(animation);
  }

  for (const node of figure.querySelectorAll<HTMLElement | SVGElement>('[data-motion]')) {
    const [kind, from, to] = node.dataset.motion!.split(' ');
    const start = Number(from);
    const end = Number(to);
    switch (kind) {
      case 'draw':
        track(node, start, end, [{ strokeDashoffset: '1' }, { strokeDashoffset: '0' }]);
        break;
      case 'lift':
        track(node, start, end, [{ transform: 'translateY(14px)', opacity: 0.22 }, { transform: 'translateY(0)', opacity: 1 }]);
        break;
      case 'fill':
        track(node, start, end, [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }]);
        break;
      case 'branch':
        track(node, start, end, [{ clipPath: 'var(--origin)' }, { clipPath: 'inset(-48px -4px 0 0)' }]);
        break;
      case 'reveal':
        track(node, start, end, [{ clipPath: 'inset(-16px 100% -16px 0)' }, { clipPath: 'inset(-16px 0% -16px 0)' }]);
        break;
      case 'highlight':
        track(node, start, end, [{ opacity: 0 }, { opacity: 1 }, { opacity: 1 }, { opacity: 0 }]);
        break;
      case 'fade':
        track(node, start, end, [{ opacity: 0.12 }, { opacity: 1 }]);
        break;
    }
  }

  let time = 0;
  let playing = !motion.matches;
  let visible = false;
  let frame = 0;
  let previous = 0;

  function seek(seconds: number) {
    time = Math.max(0, Math.min(duration, seconds));
    for (const effect of tracks) effect.currentTime = time * 1000;
    slider.valueAsNumber = time;
    slider.style.setProperty('--progress', (100 * time / duration) + '%');
    const label = time.toFixed(1) + ' of ' + duration + ' seconds';
    if (slider.getAttribute('aria-valuetext') !== label) slider.setAttribute('aria-valuetext', label);
  }

  function tick(now: number) {
    seek(time + (now - previous) / 1000);
    previous = now;
    if (time >= duration) setPlaying(false);
    else frame = requestAnimationFrame(tick);
  }

  function setPlaying(on: boolean) {
    cancelAnimationFrame(frame);
    playing = on;
    toggle.setAttribute('aria-label', playing ? 'pause' : 'play');
    if (playing && visible && !document.hidden) {
      previous = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }

  controls.hidden = false;
  seek(motion.matches ? duration : 0);
  toggle.addEventListener('click', () => {
    if (time >= duration) seek(0);
    setPlaying(!playing);
  });
  figure.addEventListener('change', event => {
    if (event.target instanceof HTMLInputElement && event.target.type === 'radio') {
      setPlaying(false);
      seek(duration);
    }
  });
  controls.querySelector('[data-replay]')!.addEventListener('click', () => {
    seek(0);
    setPlaying(true);
  });
  slider.addEventListener('input', () => {
    setPlaying(false);
    seek(slider.valueAsNumber);
  });
  motion.addEventListener('change', () => {
    if (motion.matches) {
      setPlaying(false);
      seek(duration);
    }
  });
  document.addEventListener('visibilitychange', () => setPlaying(playing));
  // Let readers pause a figure, scroll away, and find it at the same frame.
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting && entry.intersectionRatio >= 0.35;
    setPlaying(playing);
  }, { threshold: 0.35 });
  observer.observe(figure);
}
