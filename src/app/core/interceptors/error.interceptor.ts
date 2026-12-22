import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';

import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { NotificationService } from '../services/notification.service';
import { AuthService } from '../auth/auth.service';

export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const notify = inject(NotificationService);
  const authService = inject(AuthService);

  // Login / password-reset failures are shown inline on the auth pages —
  // a global toast on top of the form banner would be double noise.
  const isAuthFormEndpoint =
    req.url.includes('/auth/login') ||
    req.url.includes('/auth/forgot-password') ||
    req.url.includes('/auth/reset-password');

  return next(req).pipe(
    catchError((error: HttpErrorResponse) => {
      // A 401 while "View As" is running means the 15-minute
      // impersonation token expired — unwind back to the admin session
      // instead of stranding the user on a dead token.
      if (error.status === 401 && authService.isImpersonating()) {
        authService.handleImpersonationExpiry();
        return throwError(() => error);
      }

      if (isAuthFormEndpoint) {
        return throwError(() => error);
      }

      switch (error.status) {
        case 400:
          notify.error('Validation Error', error.error?.message ?? 'Invalid request');

          break;

        case 401:
          notify.error('Unauthorized', 'Please login again');

          break;

        case 403:
          notify.error('Access Denied', 'You do not have permission');

          break;

        case 404:
          notify.error('Not Found', 'Requested resource not found');

          break;

        case 500:
          notify.error('Server Error', 'Internal server error');

          break;

        default:
          notify.error('Error', error.message);
      }

      return throwError(() => error);
    }),
  );
};
