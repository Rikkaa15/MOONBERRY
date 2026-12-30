import { useEffect, useRef } from 'react';
import { animate, motion, useReducedMotion, useTransform } from 'framer-motion';

export default function WelcomeScreen({ progress, onStart, onComplete }) {
  const prefersReducedMotion = useReducedMotion();
  const screenRef = useRef(null);
  const touchY = useRef(null);
  const target = useRef(0);
  const started = useRef(false);
  const finishing = useRef(false);
  const finished = useRef(false);
  const controls = useRef(null);
  const sequence = useRef(0);
  const onStartRef = useRef(onStart);
  const onCompleteRef = useRef(onComplete);
  onStartRef.current = onStart;
  onCompleteRef.current = onComplete;

  const screenY = useTransform(progress, [0, 1], prefersReducedMotion ? [0, 0] : ['0%', '-100%']);
  const screenOpacity = useTransform(progress, [0, 0.5, 1], [1, 0.82, 0]);
  const artOpacity = useTransform(progress, [0, 0.45, 0.82, 1], [1, 0.7, 0.24, 0]);
  const contentOpacity = useTransform(progress, [0, 0.65, 1], [1, 0.82, 0]);

  function begin() {
    if (started.current) return;
    started.current = true;
    onStartRef.current();
  }

  function animateTo(value, duration) {
    const id = ++sequence.current;
    controls.current?.stop();
    controls.current = animate(progress, value, { duration, ease: [0.42, 0, 0.58, 1] });
    controls.current.then(() => {
      if (id !== sequence.current || value < 1 || finished.current) return;
      finished.current = true;
      onCompleteRef.current();
    });
  }

  function addGestureProgress(distance) {
    if (finishing.current || finished.current || distance <= 0) return;
    begin();
    target.current = Math.min(1, target.current + Math.min(distance / 1000, 0.12));
    if (target.current >= 1) finishing.current = true;
    animateTo(target.current, prefersReducedMotion ? 0.06 : 0.34);
  }

  function finishFromTap() {
    if (finished.current || finishing.current) return;
    begin();
    finishing.current = true;
    target.current = 1;
    animateTo(1, prefersReducedMotion ? 0.16 : 2.75);
  }

  useEffect(() => {
    const screen = screenRef.current;
    if (!screen) return undefined;

    function handleWheel(event) {
      event.preventDefault();
      if (event.deltaY > 0) addGestureProgress(event.deltaY);
    }

    screen.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      screen.removeEventListener('wheel', handleWheel);
      sequence.current += 1;
      controls.current?.stop();
      touchY.current = null;
    };
  }, []);

  function handleTouchMove(event) {
    const y = event.touches[0]?.clientY;
    if (y === undefined || touchY.current === null) return;
    addGestureProgress(Math.abs(touchY.current - y));
    touchY.current = y;
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      finishFromTap();
    }
  }

  return <motion.main
    ref={screenRef}
    className="welcome-screen"
    role="button"
    tabIndex={0}
    aria-label="Open the Moonberry dashboard"
    style={{ y: screenY, opacity: screenOpacity }}
    onClick={finishFromTap}
    onKeyDown={handleKeyDown}
    onTouchStart={event => { touchY.current = event.touches[0]?.clientY ?? null; }}
    onTouchMove={handleTouchMove}
    onTouchEnd={() => { touchY.current = null; }}
  >
    <motion.img
      className="welcome-art"
      src="/images/moonberry-welcome.png"
      alt="Watercolour botanical scene with sage leaves, a crescent moon, and stars"
      style={{ opacity: artOpacity }}
    />
    <motion.div className="welcome-content" style={{ opacity: contentOpacity }}>
      <div className="welcome-copy-block">
        <div className="welcome-brand">Moonberry</div>
        <h1 id="welcome-title">A little space to understand your cycle.</h1>
        <p className="welcome-copy">Your body has its own rhythm. Let&apos;s get to know it together.</p>
        <div className="welcome-hint" aria-hidden="true">
          <span>Swipe to begin</span><span className="welcome-hint-arrow">↓</span>
        </div>
      </div>
    </motion.div>
  </motion.main>;
}
