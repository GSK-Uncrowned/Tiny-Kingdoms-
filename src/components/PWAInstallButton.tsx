import React, { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function PWAInstallButton() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: fullscreen)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(standalone);
    setIsIOS(/iphone|ipad|ipod/.test(window.navigator.userAgent.toLowerCase()));

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (isInstalled) return null;

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
    }
  };

  if (deferredPrompt) {
    return (
      <button
        type="button"
        onClick={handleInstall}
        style={{ '--btn-shadow': '#1A4E99' } as React.CSSProperties}
        className="toy-btn font-display font-bold bg-[#3B82F6] hover:bg-[#2563EB] text-white text-xs px-3 py-1.5 rounded-xl flex items-center gap-1.5 whitespace-nowrap cursor-pointer toy-text-outline-sm"
      >
        <Download className="w-3.5 h-3.5" />
        Install
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          style={{ '--btn-shadow': '#9c7f56' } as React.CSSProperties}
          className="toy-btn font-display font-bold bg-[#fff7e8] text-[#3a2415] text-xs px-3 py-1.5 rounded-xl flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          Install
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 pointer-events-auto">
            <div className="toy-tray w-full max-w-xs p-5 flex flex-col gap-3 animate-card-pop">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-lg text-[#3a2415]">Install Tiny Kingdoms</h3>
                <button
                  type="button"
                  aria-label="Close"
                  onClick={() => setShowIOSGuide(false)}
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-[#6e5238] hover:bg-[#ead8bb] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-sm font-bold text-[#59402b] leading-snug">
                1. Tap <strong>Share</strong> in Safari.<br />
                2. Choose <strong>Add to Home Screen</strong> to play fullscreen.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                style={{ '--btn-shadow': '#1A4E99' } as React.CSSProperties}
                className="toy-btn font-display font-bold bg-[#3B82F6] text-white py-2 rounded-xl text-sm cursor-pointer toy-text-outline-sm"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
