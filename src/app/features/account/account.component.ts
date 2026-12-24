import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AbstractControl, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { ButtonModule } from 'primeng/button';
import { AuthService } from '../../core/auth/auth.service';
import { UserFacadeService } from '../../core/services/user-facade.service';
import { NotificationService } from '../../core/services/notification.service';

const USERNAME_PATTERN = /^[a-z0-9._-]+$/;

function passwordsMatch(group: AbstractControl): { [key: string]: boolean } | null {
  const newPassword = group.get('newPassword')?.value ?? '';
  const confirmPassword = group.get('confirmPassword')?.value ?? '';
  return newPassword === confirmPassword ? null : { passwordMismatch: true };
}

/**
 * "My Account" dialog — self-service rename + password change.
 *
 * Opened from the shell header's user pill. Username changes force a
 * re-login (the backend revokes refresh tokens because the JWT embeds
 * the old username), so success calls authService.logout().
 *
 * HTTP errors are toasted by error.interceptor (these /auth routes are
 * NOT in its skip list) — component error callbacks only clear saving.
 */
@Component({
  selector: 'app-account',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, DialogModule, InputTextModule, ButtonModule],
  templateUrl: './account.component.html',
})
export class AccountComponent {
  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  private userFacade = inject(UserFacadeService);
  private notify = inject(NotificationService);

  readonly visible = signal(false);
  readonly savingUsername = signal(false);
  readonly savingPassword = signal(false);

  readonly usernameForm = this.fb.nonNullable.group({
    newUsername: [
      '',
      [Validators.required, Validators.minLength(3), Validators.pattern(USERNAME_PATTERN)],
    ],
    currentPassword: ['', [Validators.required]],
  });

  readonly passwordForm = this.fb.nonNullable.group(
    {
      currentPassword: ['', [Validators.required]],
      newPassword: ['', [Validators.required, Validators.minLength(8)]],
      confirmPassword: ['', [Validators.required]],
    },
    { validators: passwordsMatch },
  );

  get currentUsername(): string {
    return this.userFacade.currentUser()?.username ?? '';
  }

  open(): void {
    this.usernameForm.reset({ newUsername: this.currentUsername, currentPassword: '' });
    this.passwordForm.reset({ currentPassword: '', newPassword: '', confirmPassword: '' });
    this.visible.set(true);
  }

  close(): void {
    this.visible.set(false);
  }

  changeUsername(): void {
    if (this.usernameForm.invalid) {
      this.usernameForm.markAllAsTouched();
      return;
    }
    const { newUsername, currentPassword } = this.usernameForm.getRawValue();
    if (newUsername === this.currentUsername) {
      this.notify.error('Username unchanged', 'Enter a different username.');
      return;
    }

    this.savingUsername.set(true);
    this.authService.changeUsername(currentPassword, newUsername).subscribe({
      next: () => {
        this.savingUsername.set(false);
        this.notify.success('Username changed', 'Please sign in with your new username.');
        this.close();
        this.authService.logout();
      },
      error: () => this.savingUsername.set(false),
    });
  }

  changePassword(): void {
    if (this.passwordForm.invalid) {
      this.passwordForm.markAllAsTouched();
      return;
    }
    const { currentPassword, newPassword } = this.passwordForm.getRawValue();

    this.savingPassword.set(true);
    this.authService.changePassword(currentPassword, newPassword).subscribe({
      next: () => {
        this.savingPassword.set(false);
        this.notify.success('Password changed', 'Your new password is now active.');
        this.close();
        this.passwordForm.reset({
          currentPassword: '',
          newPassword: '',
          confirmPassword: '',
        });
      },
      error: () => this.savingPassword.set(false),
    });
  }
}
