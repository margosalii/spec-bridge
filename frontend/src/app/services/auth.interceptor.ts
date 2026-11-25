import { HttpInterceptorFn } from '@angular/common/http';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const raw = localStorage.getItem('specbridge_session');
  if (raw) {
    try {
      const session = JSON.parse(raw);
      if (session?.token) {
        const cloned = req.clone({
          setHeaders: { Authorization: `Bearer ${session.token}` }
        });
        return next(cloned);
      }
    } catch {}
  }
  return next(req);
};
