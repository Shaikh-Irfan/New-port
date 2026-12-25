/* =========================================================
   Minimal Dark Mode Portfolio — Interactive Scripts
   1. Scroll-reveal via IntersectionObserver
   2. Multi-screenshot mockup carousels (auto-cycle + pause on hover)
   3. Full-screen lightbox modal with keyboard navigation
   4. Smooth INR / USD currency pill toggle
   ========================================================= */

document.addEventListener('DOMContentLoaded', () => {
  /* ---------------------------------------------------------
     0. Handwriting Signature Preloader
     --------------------------------------------------------- */
  const preloader = document.getElementById('preloader');
  if (preloader) {
    // Measure each SVG path so stroke-dasharray matches its exact length
    preloader.querySelectorAll('.sig-path').forEach((path) => {
      const length = path.getTotalLength();
      path.style.setProperty('--len', length);
    });

    // Prevent background scrolling while the signature draws
    document.body.style.overflow = 'hidden';

    // Start drawing on the next frame
    requestAnimationFrame(() => {
      preloader.classList.add('is-animating');
    });

    // Fade out cleanly right after the underline swoosh completes (~2.15s)
    setTimeout(() => {
      preloader.classList.add('is-done');
      document.body.style.overflow = '';
    }, 2150);
  }

  /* ---------------------------------------------------------
     1. Scroll Reveal
     --------------------------------------------------------- */
  const revealEls = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
    );
    revealEls.forEach((el) => observer.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add('is-visible'));
  }

 /* ---------------------------------------------------------
     2. Collect Project Galleries & Init Carousels (Auto-Detect)
     --------------------------------------------------------- */
  const galleries = {};

  document.querySelectorAll('.mockup-frame[data-carousel]').forEach((frame) => {
    const key = frame.dataset.carousel;
    const allSlides = Array.from(frame.querySelectorAll('.mockup-slide'));
    const dotsWrap = frame.querySelector('.carousel-dots');
    const counterEl = frame.querySelector('.mockup-counter');
    const prevBtn = frame.querySelector('.carousel-btn.prev');
    const nextBtn = frame.querySelector('.carousel-btn.next');
    const viewport = frame.querySelector('.mockup-viewport');

    let validSlides = [];
    let dots = [];
    let index = 0;
    let timer = null;

    // Wait for every image to either load or fail, then keep only valid ones
    const checks = allSlides.map((slide) => {
      return new Promise((resolve) => {
        const img = slide.querySelector('img');
        if (img.complete) {
          resolve({ slide, img, ok: img.naturalWidth > 0 });
        } else {
          img.addEventListener('load', () => resolve({ slide, img, ok: true }), { once: true });
          img.addEventListener('error', () => resolve({ slide, img, ok: false }), { once: true });
        }
      });
    });

    Promise.all(checks).then((results) => {
      const loaded = results.filter((r) => r.ok);
      const failed = results.filter((r) => !r.ok);

      // Remove broken slides from the DOM so they never show up in carousel or dots
      failed.forEach((r) => r.slide.remove());

      if (loaded.length === 0) {
        // Fallback if a project has zero images yet
        frame.classList.add('is-single');
        return;
      }

      validSlides = loaded.map((r) => r.slide);

      // Build lightbox gallery from only the loaded images
      galleries[key] = loaded.map((r) => ({
        src: r.img.getAttribute('src'),
        alt: r.img.getAttribute('alt') || '',
        caption: r.slide.dataset.caption || '',
        broken: false,
      }));

      // Auto-orient viewport aspect ratio to match the current image
      function syncAspectRatio(i) {
        const img = loaded[i].img;
        if (img.naturalWidth && img.naturalHeight) {
          viewport.style.aspectRatio = `${img.naturalWidth} / ${img.naturalHeight}`;
        }
      }

      function goTo(newIndex) {
        index = (newIndex + validSlides.length) % validSlides.length;
        validSlides.forEach((s, i) => s.classList.toggle('is-active', i === index));
        dots.forEach((d, i) => d.classList.toggle('is-active', i === index));
        syncAspectRatio(index);
        if (counterEl) {
          counterEl.textContent = `${index + 1} / ${validSlides.length}`;
        }
      }

      function startAuto() {
        stopAuto();
        if (validSlides.length > 1) {
          timer = setInterval(() => goTo(index + 1), 4000);
        }
      }

      function stopAuto() {
        if (timer) {
          clearInterval(timer);
          timer = null;
        }
      }

      // Build dots only if there is more than 1 screenshot
      dotsWrap.innerHTML = '';
      if (validSlides.length === 1) {
        frame.classList.add('is-single');
      } else {
        frame.classList.remove('is-single');
        validSlides.forEach((_, i) => {
          const dot = document.createElement('button');
          dot.type = 'button';
          dot.className = `carousel-dot${i === 0 ? ' is-active' : ''}`;
          dot.setAttribute('aria-label', `Show screenshot ${i + 1}`);
          dot.addEventListener('click', (e) => {
            e.stopPropagation();
            goTo(i);
          });
          dotsWrap.appendChild(dot);
        });
        dots = Array.from(dotsWrap.querySelectorAll('.carousel-dot'));
      }

      prevBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        goTo(index - 1);
      });

      nextBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        goTo(index + 1);
      });

      viewport.addEventListener('click', () => openLightbox(key, index));

      const row = frame.closest('.project-row');
      row.addEventListener('mouseenter', stopAuto);
      row.addEventListener('mouseleave', startAuto);

      goTo(0);
      startAuto();
    });
  });

  /* ---------------------------------------------------------
     3. Lightbox Modal
     --------------------------------------------------------- */
  const lightbox = document.getElementById('lightbox');
  const lbImg = document.getElementById('lightbox-img');
  const lbFallback = document.getElementById('lightbox-fallback');
  const lbCaption = document.getElementById('lightbox-caption');
  const lbCounter = document.getElementById('lightbox-counter');
  const lbClose = lightbox.querySelector('.lightbox-close');
  const lbBackdrop = lightbox.querySelector('.lightbox-backdrop');
  const lbPrev = lightbox.querySelector('.lightbox-prev');
  const lbNext = lightbox.querySelector('.lightbox-next');

  let activeKey = null;
  let activeIndex = 0;

  function renderLightbox() {
    const items = galleries[activeKey];
    if (!items) return;
    const item = items[activeIndex];

    lbCaption.textContent = item.caption;
    lbCounter.textContent = `${activeIndex + 1} / ${items.length}`;

    if (item.broken) {
      lbImg.style.display = 'none';
      lbFallback.textContent = item.src;
      lbFallback.classList.remove('is-hidden');
      lbFallback.style.display = 'flex';
    } else {
      lbImg.style.display = 'block';
      lbImg.src = item.src;
      lbImg.alt = item.alt;
      lbFallback.classList.add('is-hidden');
      lbFallback.style.display = 'none';
    }
  }

  function openLightbox(key, startIndex = 0) {
    activeKey = key;
    activeIndex = startIndex;
    renderLightbox();
    lightbox.classList.add('is-open');
    lightbox.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function closeLightbox() {
    lightbox.classList.remove('is-open');
    lightbox.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  function stepLightbox(delta) {
    if (!activeKey) return;
    const len = galleries[activeKey].length;
    activeIndex = (activeIndex + delta + len) % len;
    renderLightbox();
  }

  // Trigger button for password-protected ORBIT project
  document.querySelectorAll('[data-open-gallery]').forEach((btn) => {
    btn.addEventListener('click', () => openLightbox(btn.dataset.openGallery, 0));
  });

  lbClose.addEventListener('click', closeLightbox);
  lbBackdrop.addEventListener('click', closeLightbox);
  lbPrev.addEventListener('click', () => stepLightbox(-1));
  lbNext.addEventListener('click', () => stepLightbox(1));

  document.addEventListener('keydown', (e) => {
    if (!lightbox.classList.contains('is-open')) return;
    if (e.key === 'Escape') closeLightbox();
    if (e.key === 'ArrowLeft') stepLightbox(-1);
    if (e.key === 'ArrowRight') stepLightbox(1);
  });

  /* ---------------------------------------------------------
     4. INR / USD Currency Toggle
     --------------------------------------------------------- */
  const toggleGroup = document.querySelector('.currency-toggle');
  const toggleBtns = toggleGroup.querySelectorAll('.toggle-btn');
  const priceEls = document.querySelectorAll('.price-amount');

  toggleBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const currency = btn.dataset.currency;
      toggleGroup.dataset.active = currency;
      toggleBtns.forEach((b) => b.classList.toggle('is-active', b === btn));

      priceEls.forEach((el) => {
        el.classList.add('is-swapping');
        setTimeout(() => {
          el.textContent = el.dataset[currency];
          el.classList.remove('is-swapping');
        }, 160);
      });
    });
  });

  /* ---------------------------------------------------------
     5. About Profile Photo Fallback
     --------------------------------------------------------- */
  const profileFrame = document.querySelector('.profile-frame');
  const profileImg = profileFrame?.querySelector('.profile-img');
  if (profileFrame && profileImg) {
    const showInitials = () => profileFrame.classList.add('is-broken');
    profileImg.addEventListener('error', showInitials);
    if (profileImg.complete && profileImg.naturalWidth === 0) {
      showInitials();
    }
  }

  /* ---------------------------------------------------------
     6. Interactive 3D Mouse Tilt (Desktop Only)
     --------------------------------------------------------- */
  if (window.matchMedia('(hover: hover)').matches) {
    document.querySelectorAll('.project-row').forEach((row) => {
      const frame = row.querySelector('.mockup-frame');
      if (!frame) return;

      row.addEventListener('mousemove', (e) => {
        if (!row.classList.contains('is-visible')) return;
        const rect = frame.getBoundingClientRect();
        const x = (e.clientX - rect.left) / rect.width - 0.5; // -0.5 to 0.5
        const y = (e.clientY - rect.top) / rect.height - 0.5;
        const rotY = x * 10;   // gentle horizontal tilt
        const rotX = -y * 8;   // gentle vertical tilt

        frame.style.transition = 'transform 0.12s ease-out, box-shadow 0.3s ease, border-color 0.3s ease';
        frame.style.transform = `translateY(-8px) rotateX(${rotX}deg) rotateY(${rotY}deg) translateZ(24px)`;
      });

      row.addEventListener('mouseleave', () => {
        frame.style.transition = '';
        frame.style.transform = '';
      });
    });
  }

  /* ---------------------------------------------------------
     7. Touch Swipe Support (Carousels & Lightbox)
     --------------------------------------------------------- */
  function attachSwipe(el, onLeft, onRight) {
    let startX = 0;
    let startY = 0;
    el.addEventListener(
      'touchstart',
      (e) => {
        startX = e.changedTouches[0].screenX;
        startY = e.changedTouches[0].screenY;
      },
      { passive: true }
    );
    el.addEventListener(
      'touchend',
      (e) => {
        const dx = e.changedTouches[0].screenX - startX;
        const dy = e.changedTouches[0].screenY - startY;
        // Only trigger horizontal swipe if user isn't scrolling vertically
        if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) {
          if (dx < 0) onLeft();
          else onRight();
        }
      },
      { passive: true }
    );
  }

  // Swipe inside each project mockup
  document.querySelectorAll('.mockup-frame[data-carousel]').forEach((frame) => {
    const viewport = frame.querySelector('.mockup-viewport');
    const prevBtn = frame.querySelector('.carousel-btn.prev');
    const nextBtn = frame.querySelector('.carousel-btn.next');
    if (viewport && prevBtn && nextBtn) {
      attachSwipe(
        viewport,
        () => nextBtn.click(),
        () => prevBtn.click()
      );
    }
  });

  // Swipe inside the full-screen lightbox
  const lbStage = document.querySelector('.lightbox-stage');
  if (lbStage) {
    attachSwipe(
      lbStage,
      () => stepLightbox(1),
      () => stepLightbox(-1)
    );
  }
});
