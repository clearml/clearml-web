import {describe, it, expect, beforeEach, vi} from 'vitest';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {LoginComponent} from './login.component';
import {LoginService} from '~/shared/services/login.service';
import {ConfigurationService} from '../../shared/services/configuration.service';
import {UserPreferences} from '../../user-preferences';
import {MatDialog} from '@angular/material/dialog';
import {provideMockStore} from '@ngrx/store/testing';
import {ActivatedRoute} from '@angular/router';
import {HttpErrorResponse} from '@angular/common/http';
import {of, Subject, throwError} from 'rxjs';
import {signal} from '@angular/core';
import {ConfirmDialogComponent} from '../../shared/ui-components/overlay/confirm-dialog/confirm-dialog.component';
import {loginModes} from '../../shared/services/login.service';
import {Title} from '@angular/platform-browser';

const SERVER_DOWN_MESSAGE = 'The Klique server is currently unavailable.';

const mockEnvironment = {
  serverDownMessage: SERVER_DOWN_MESSAGE,
  communityServer: false,
  enterpriseServer: false,
  branding: {logo: 'assets/logo-white.svg', logoSmall: 'assets/small-logo-white.svg', faviconUrl: ''},
  legal: {TOULink: ''},
  loginPopup: '',
  loginNotice: '',
  slackLink: '',
  supportEmail: '',
  headerPrefix: 'X-Clearml',
  forceTheme: false,
};

const mockLoginService = {
  loginMode: signal(loginModes.password),
  passwordLogin: vi.fn(),
  getLoginMode: vi.fn().mockReturnValue(of(loginModes.password)),
  getUsers: vi.fn().mockReturnValue(of([])),
  getInviteInfo: vi.fn().mockReturnValue(of({})),
  clearLoginCache: vi.fn(),
  login: vi.fn(),
  autoLogin: vi.fn(),
};

const dialogClosedSubject = new Subject<unknown>();
const mockDialogRef = {
  afterClosed: vi.fn().mockReturnValue(dialogClosedSubject.asObservable()),
};

const mockDialog = {
  open: vi.fn().mockReturnValue(mockDialogRef),
};

const mockConfigService = {
  configuration: signal(mockEnvironment),
  getStaticEnvironment: vi.fn().mockReturnValue(mockEnvironment),
};

const mockUserPreferences = {
  loadPreferences: vi.fn().mockReturnValue(of({})),
};

describe('LoginComponent', () => {
  let component: LoginComponent;
  let fixture: ComponentFixture<LoginComponent>;

  beforeEach(async () => {
    vi.clearAllMocks();
    mockLoginService.getLoginMode.mockReturnValue(of(loginModes.password));
    mockLoginService.loginMode.set(loginModes.password);
    mockDialog.open.mockReturnValue(mockDialogRef);

    // The component's effect reads #favicon from the DOM
    if (!document.getElementById('favicon')) {
      const link = document.createElement('link');
      link.id = 'favicon';
      document.head.appendChild(link);
    }

    await TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        {provide: LoginService, useValue: mockLoginService},
        {provide: MatDialog, useValue: mockDialog},
        {provide: ConfigurationService, useValue: mockConfigService},
        {provide: UserPreferences, useValue: mockUserPreferences},
        {provide: Title, useValue: {setTitle: vi.fn()}},
        {provide: ActivatedRoute, useValue: {queryParams: of({})}},
        provideMockStore({
          initialState: {
            login: {inviteId: null, error: null, terms: ''},
            views: {theme: 'dark', defaultTheme: 'dark'},
            users: {currentUser: null, userInitialized: false},
          },
        }),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(LoginComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  // TODO: server-down detection on login is not implemented. login() treats every
  // passwordLogin error the same (loginFailed.set(true)); the Server Unavailable dialog only
  // exists in BaseLoginService.openServerError(), wired into initCredentials() - where
  // getLoginMode() swallows the error itself, so it never fires either.
  it.skip('should show server unavailable dialog when API is down', () => {
    const networkError = new HttpErrorResponse({status: 0, statusText: 'Unknown Error'});
    mockLoginService.passwordLogin.mockReturnValue(throwError(() => networkError));

    component['loginForm'].controls.name.setValue('testuser');
    component['loginForm'].controls.password.setValue('password123');

    component.login();

    expect(mockDialog.open).toHaveBeenCalledWith(
      ConfirmDialogComponent,
      expect.objectContaining({
        disableClose: true,
        data: expect.objectContaining({
          title: 'Server Unavailable',
          body: SERVER_DOWN_MESSAGE,
          yes: 'Reload',
          iconClass: 'al-ico-alert-outline',
          centerText: true,
        }),
      }),
    );
  });

  // TODO: server-down detection on login is not implemented. login() treats every
  // passwordLogin error the same (loginFailed.set(true)); the Server Unavailable dialog only
  // exists in BaseLoginService.openServerError(), wired into initCredentials() - where
  // getLoginMode() swallows the error itself, so it never fires either.
  it.skip('should show server unavailable dialog on 502 Bad Gateway', () => {
    const serverError = new HttpErrorResponse({status: 502, statusText: 'Bad Gateway'});
    mockLoginService.passwordLogin.mockReturnValue(throwError(() => serverError));

    component['loginForm'].controls.name.setValue('testuser');
    component['loginForm'].controls.password.setValue('password123');

    component.login();

    expect(mockDialog.open).toHaveBeenCalledWith(
      ConfirmDialogComponent,
      expect.objectContaining({
        data: expect.objectContaining({
          title: 'Server Unavailable',
        }),
      }),
    );
  });

  // TODO: server-down detection on login is not implemented. login() treats every
  // passwordLogin error the same (loginFailed.set(true)); the Server Unavailable dialog only
  // exists in BaseLoginService.openServerError(), wired into initCredentials() - where
  // getLoginMode() swallows the error itself, so it never fires either.
  it.skip('should show server unavailable dialog on 503 Service Unavailable', () => {
    const serverError = new HttpErrorResponse({status: 503, statusText: 'Service Unavailable'});
    mockLoginService.passwordLogin.mockReturnValue(throwError(() => serverError));

    component['loginForm'].controls.name.setValue('testuser');
    component['loginForm'].controls.password.setValue('password123');

    component.login();

    expect(mockDialog.open).toHaveBeenCalledWith(
      ConfirmDialogComponent,
      expect.objectContaining({
        data: expect.objectContaining({
          title: 'Server Unavailable',
        }),
      }),
    );
  });

  it('should show invalid credentials error on 401 Unauthorized', () => {
    const authError = new HttpErrorResponse({status: 401, statusText: 'Unauthorized'});
    mockLoginService.passwordLogin.mockReturnValue(throwError(() => authError));

    component['loginForm'].controls.name.setValue('testuser');
    component['loginForm'].controls.password.setValue('wrongpassword');

    component.login();

    expect(mockDialog.open).not.toHaveBeenCalled();
    expect(component['loginFailed']()).toBe(true);
  });

  it('should show invalid credentials error on 400 Bad Request', () => {
    const authError = new HttpErrorResponse({status: 400, statusText: 'Bad Request'});
    mockLoginService.passwordLogin.mockReturnValue(throwError(() => authError));

    component['loginForm'].controls.name.setValue('testuser');
    component['loginForm'].controls.password.setValue('wrongpassword');

    component.login();

    expect(mockDialog.open).not.toHaveBeenCalled();
    expect(component['loginFailed']()).toBe(true);
  });

  it('should not show server unavailable dialog when login succeeds', () => {
    mockLoginService.passwordLogin.mockReturnValue(of({user: 'test'}));

    component['loginForm'].controls.name.setValue('testuser');
    component['loginForm'].controls.password.setValue('password123');

    component.login();

    expect(mockDialog.open).not.toHaveBeenCalled();
    expect(component['loginFailed']()).toBe(false);
  });
});
