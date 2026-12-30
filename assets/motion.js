(() => {
  'use strict';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
  const hero = document.querySelector('.hero');
  const art = hero?.querySelector('.hero-art');
  let frame = 0;
  if (hero && art) {
    hero.addEventListener('pointermove', event => {
      if (reduced.matches || !finePointer.matches) return;
      const bounds = hero.getBoundingClientRect();
      const x = (event.clientX - bounds.left) / bounds.width - .5;
      const y = (event.clientY - bounds.top) / bounds.height - .5;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        art.style.setProperty('--pan-x', `${x * -24}px`);
        art.style.setProperty('--pan-y', `${y * -16}px`);
      });
    }, { passive: true });
    const reset = () => {
      cancelAnimationFrame(frame);
      art.style.removeProperty('--pan-x');
      art.style.removeProperty('--pan-y');
    };
    hero.addEventListener('pointerleave', reset);
    reduced.addEventListener('change', reset);
  }
  if (!reduced.matches && 'IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('in-view');
        observer.unobserve(entry.target);
      }
    }, { threshold: .35 });
    document.querySelectorAll('.section-heading').forEach(heading => observer.observe(heading));
    reduced.addEventListener('change', () => { if (reduced.matches) observer.disconnect(); });
  }
})();
