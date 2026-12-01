import { useEffect, useRef } from 'react';
import { Outlet, useLocation } from 'react-router';
import Header from './Header.jsx';

export default function AppLayout({ user, onLogout, unreadCount }) {
  const { pathname } = useLocation();
  const mainRef = useRef(null);

  // focus the new page so keyboard and screen reader users can follow it
  useEffect(() => {
    const heading = mainRef.current.querySelector('h1');
    document.title = heading ? `${heading.textContent} | Online Job Portal` : 'Online Job Portal';
    mainRef.current.focus();
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <Header user={user} onLogout={onLogout} unreadCount={unreadCount} />
      <main className="container page-content" id="main-content" ref={mainRef} tabIndex={-1}>
        <Outlet />
      </main>
      <footer className="site-footer">
        <div className="container">Online Job Portal &middot; CS 312 project</div>
      </footer>
    </>
  );
}
