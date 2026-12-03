import React, { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { WifiOff } from 'lucide-react';
import { BookingPage } from './pages/BookingPage';
import { FindMyTicketPage } from './pages/FindMyTicketPage';
import { LandingPage } from './pages/LandingPage';
import { SimulatedGatewayPage } from './pages/SimulatedGatewayPage';
import { TicketAccessPage } from './pages/TicketAccessPage';

function AppShell(): React.ReactElement {
  const [offline, setOffline] = useState<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );

  useEffect(() => {
    const onOffline = (): void => setOffline(true);
    const onOnline = (): void => setOffline(false);
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  return (
    <>
      {offline && (
        <div
          role="status"
          className="flex items-center justify-center gap-2 border-b border-error bg-error/20 px-4 py-2 text-center text-xs font-semibold text-error-on-dark"
        >
          <WifiOff className="h-4 w-4 text-error" />
          <span>You appear to be offline. Your booking draft is safely preserved in this tab.</span>
        </div>
      )}

      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/book" element={<BookingPage />} />
        <Route path="/pay/:bookingId" element={<SimulatedGatewayPage />} />
        <Route path="/find-ticket" element={<FindMyTicketPage />} />
        <Route path="/ticket-access/:token" element={<TicketAccessPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}

export function App(): React.ReactElement {
  return (
    <BrowserRouter>
      <AppShell />
    </BrowserRouter>
  );
}
