import './modals.css';
import React, { useEffect, useState, useCallback, useRef, createContext, useContext } from 'react';
import { createPortal } from 'react-dom';

export const ModalContext = createContext({
  closeModal: () => {},
  isClosing: false
});

export const useModalClose = () => useContext(ModalContext);

// Global modal stack reference counter to prevent race conditions & stuck scroll
let openModalsCount = 0;

export function lockBodyScroll() {
  openModalsCount++;
  if (openModalsCount === 1) {
    document.body.style.overflow = 'hidden';
  }
}

export function unlockBodyScroll(force = false) {
  if (force) {
    openModalsCount = 0;
    document.body.style.overflow = '';
    document.documentElement.style.overflow = '';
    return;
  }
  openModalsCount = Math.max(0, openModalsCount - 1);
  if (openModalsCount === 0) {
    document.body.style.overflow = '';
    document.documentElement.style.overflow = '';
  }
}

export default function ModalPortal({ children, onClose, maxWidth = 'max-w-lg' }) {
  const [isClosing, setIsClosing] = useState(false);
  const panel = useRef(null);
  const timer = useRef(null);
  const isClosingRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const handleClose = useCallback(() => {
    if (isClosingRef.current || !onCloseRef.current) return;
    isClosingRef.current = true;
    setIsClosing(true);
    timer.current = setTimeout(() => {
      isClosingRef.current=false;
      setIsClosing(false);
      onCloseRef.current?.();
    }, 180);
  }, []);

  useEffect(() => {
    lockBodyScroll();

    const element=panel.current;
    const previous=document.activeElement;
    const topmost=()=>Array.from(document.querySelectorAll('.classy-panel')).at(-1)===element;
    const title=element.querySelector('h1,h2,h3');
    element.setAttribute('aria-label',title?.textContent?.trim() || 'Dialog Classy');
    if (topmost() && !element.contains(previous)) element.focus({preventScroll:true});
    const handleKeyDown = (e) => {
      if (!topmost() || e.defaultPrevented) return;
      if (e.key==='Tab') {
        const targets=Array.from(element.querySelectorAll('button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled),a[href],summary,[tabindex="0"]'))
          .filter(el=>el.tabIndex>=0 && el.getClientRects().length);
        if (!targets.length) { e.preventDefault(); return; }
        const edge=e.shiftKey ? targets[0] : targets.at(-1);
        if (document.activeElement===edge || !targets.includes(document.activeElement)) {
          e.preventDefault();
          (e.shiftKey ? targets.at(-1) : targets[0]).focus();
        }
      }
      if (e.key === 'Escape' && onCloseRef.current) {
        e.preventDefault();
        handleClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      clearTimeout(timer.current);
      if(previous?.isConnected && (!document.querySelector('.classy-panel') || previous.closest('.classy-panel'))) previous.focus({preventScroll:true});
      unlockBodyScroll();
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [handleClose]);

  const handleCaptureClick = useCallback((e) => {
    // Only an explicit dismiss control may bypass the child's own handler.
    if (!panel.current?.contains(e.target) || !e.target.closest('[data-modal-close="true"]')) return;
    e.preventDefault();
    e.stopPropagation();
    handleClose();
  }, [handleClose]);

  return createPortal(
    <ModalContext.Provider value={{ closeModal: handleClose, isClosing }}>
      <div 
        onClickCapture={handleCaptureClick}
        className="classy-overlay fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] overflow-y-auto font-sans"
      >
        {/* Fullscreen Dark Dimming Backdrop with smooth fade in & fade out */}
        <div 
          className={`classy-shade fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity cursor-pointer ${
            isClosing ? 'animate-classy-backdrop-out' : 'animate-classy-backdrop'
          }`}
          onClick={handleClose}
        />
        {/* Centered Modal Content Card with smooth pop-in & pop-out */}
        <div ref={panel} role="dialog" aria-modal="true" tabIndex={-1} className={`classy-panel relative z-10 w-full ${maxWidth} my-auto ${
          isClosing ? 'animate-classy-modal-out' : 'animate-classy-modal'
        }`}>
          {children}
        </div>
      </div>
    </ModalContext.Provider>,
    document.body
  );
}
