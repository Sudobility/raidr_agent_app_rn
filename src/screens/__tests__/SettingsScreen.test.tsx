/**
 * Settings is master/detail (`SettingsStack`, `MasterDetailLayout`'s
 * navigator form): wide, the chosen section's screen shows in the detail stack
 * beside the list; narrow, it is pushed over the list. Signed out, the Account
 * section is the way in: building_blocks_rn's `LoginPage`, filling its screen
 * without a scroll view of the screen's own (the page scrolls itself).
 */
import React from 'react';
import { ScrollView } from 'react-native';
import {
  act,
  create,
  type ReactTestInstance,
  type ReactTestRenderer,
} from 'react-test-renderer';
import { LoginPage } from '@sudobility/building_blocks_rn';
import { SettingsStack } from '@/navigation/SettingsStack';
import AccountSection from '../settings/AccountSection';
import AppearanceSection from '../settings/AppearanceSection';
import { McpConnectPage } from '@sudobility/mcp_pages';
import { trackError, trackEvent } from '@/analytics';

const mockAuth = {
  user: null as null | { uid: string; email: string; displayName: string },
  isLoading: false,
  signOut: jest.fn(),
  signInWithEmail: jest.fn(() => Promise.resolve()),
  signUpWithEmail: jest.fn(() => Promise.resolve()),
  signInWithGoogle: jest.fn(() => Promise.resolve()),
  signInWithApple: jest.fn(() => Promise.resolve()),
  sendPasswordResetEmail: jest.fn(() => Promise.resolve()),
};

jest.mock('@/context/AuthContext', () => ({
  useAuth: () => mockAuth,
  GOOGLE_SIGN_IN_OFFERED: true,
  APPLE_SIGN_IN_OFFERED: false,
}));
// The real page pulls in native modules Jest cannot load; the tests read the
// props the app gives it.
jest.mock('@sudobility/building_blocks_rn', () => ({
  LoginPage: () => null,
}));
// The real screen fetches `<API>/mcp/info`; the tests read the props the app
// gives it.
jest.mock('@sudobility/mcp_pages', () => ({
  McpConnectPage: () => null,
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);
// The detail screens that need native modules (the login web view, the
// Keychain-backed API keys) stand in as markers.
jest.mock('../LoginScreen', () => ({ __esModule: true, default: () => null }));
jest.mock('../FindSiteScreen', () => {
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: () => <View testID='find-site-screen' />,
  };
});
jest.mock('../ApiKeysScreen', () => {
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: () => <View testID='api-keys-screen' />,
  };
});
// The window the layout first sizes itself by (before its own layout pass).
const mockWindow = { width: 1024, height: 800, scale: 2, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));
// Agent Email pulls viem/@scure (ESM the jest transform does not cover).
jest.mock('../settings/AgentEmailSection', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/hooks/useSiteBadges', () => ({ useSiteBadges: () => ({}) }));
jest.mock('@/lib/siteSessions', () => ({
  signOutOfSite: jest.fn(),
  signOutOfAllSites: jest.fn(),
}));
jest.mock('@/hooks/useTabBarHeight', () => ({ useTabBarHeight: () => 0 }));
jest.mock('@/i18n', () => ({
  __esModule: true,
  default: { language: 'en' },
  changeLanguage: jest.fn(),
}));
jest.mock('@/analytics', () => ({
  trackScreenView: jest.fn(),
  trackButtonClick: jest.fn(),
  trackEvent: jest.fn(),
  trackError: jest.fn(),
}));
jest.mock('@/config/constants', () => ({
  SUPPORTED_LANGUAGES: ['en'],
  COMPANY_NAME: 'Test',
  APP_NAME: 'raidr agent',
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
}));
jest.mock('@react-navigation/native', () => {
  // The real container/independent-tree, so `MasterDetailLayout`'s own
  // navigation stack (its narrow drill-in) mounts in the test; its default
  // theme carries the `colors` the native-stack header reads.
  const actual = jest.requireActual('@react-navigation/native');
  return {
    ...actual,
    useTheme: () => actual.DefaultTheme,
    useNavigation: () => {
      // Inside `MasterDetailLayout`'s own container (the narrow drill-in) the
      // real hook resolves, so `showDetail`/`showMaster` work. The screen's
      // NavBar sits outside any container, where the real hook throws — there
      // we stand in a stack root with nothing to pop.
      try {
        return actual.useNavigation();
      } catch {
        return { canGoBack: () => false, goBack: jest.fn() };
      }
    },
  };
});

/** Settings in a window `width` wide (laid out to it, as natively). */
function renderScreen(width = 1024): ReactTestRenderer {
  mockWindow.width = width;
  let tree: ReactTestRenderer | undefined;
  act(() => {
    tree = create(<SettingsStack />);
  });
  layOut(tree!, width);
  return tree!;
}

/** Lay the layout out at `width`, as the native layout pass would. */
function layOut(tree: ReactTestRenderer, width: number): void {
  const view = tree.root.find(n => n.props.testID === 'master-detail');
  act(() => {
    view.props.onLayout({ nativeEvent: { layout: { width, height: 800 } } });
  });
}

function press(tree: ReactTestRenderer, id: string): void {
  const entry = tree.root.find(
    n =>
      n.props.testID === `split-entry-${id}` &&
      typeof n.props.onPress === 'function'
  );
  act(() => {
    entry.props.onPress();
  });
}

const sectionScreen = (tree: ReactTestRenderer, id: string) =>
  tree.root.find(
    n =>
      n.props.testID === `settings-section-${id}` && typeof n.type === 'string'
  );

const isApiKeys = (n: ReactTestInstance) =>
  n.props.testID === 'api-keys-screen' && typeof n.type === 'string';

const isFindSite = (n: ReactTestInstance) =>
  n.props.testID === 'find-site-screen' && typeof n.type === 'string';

const hasDetail = (tree: ReactTestRenderer) =>
  tree.root.findAll(
    n =>
      typeof n.props.testID === 'string' &&
      n.props.testID.startsWith('settings-section-')
  ).length > 0;

describe('SettingsScreen layout', () => {
  beforeEach(() => {
    mockAuth.user = null;
  });

  it('lists the sections, then API Keys', () => {
    const tree = renderScreen();
    const ids = tree.root
      .findAll(
        n =>
          typeof n.props.testID === 'string' &&
          n.props.testID.startsWith('split-entry-') &&
          typeof n.props.onPress === 'function'
      )
      .map(n => n.props.testID);
    expect([...new Set(ids)]).toEqual([
      'split-entry-account',
      'split-entry-appearance',
      'split-entry-credentials',
      'split-entry-agentEmail',
      'split-entry-passwords',
      'split-entry-claude',
      'split-entry-app',
      'split-entry-apiKeys',
    ]);
  });

  it('pushes the section over the list when narrow', () => {
    const tree = renderScreen(390);
    // One column: the list, no detail beside it.
    expect(hasDetail(tree)).toBe(false);
    press(tree, 'credentials');
    expect(sectionScreen(tree, 'credentials')).toBeTruthy();
  });

  it('keeps the chosen section across the breakpoint', () => {
    const tree = renderScreen(390);
    press(tree, 'appearance');
    // Rotated wide: the detail beside the list is the same section, marked.
    layOut(tree, 1024);
    expect(tree.root.findAllByType(AppearanceSection)).toHaveLength(1);
    expect(tree.root.findAllByType(AccountSection)).toHaveLength(0);
    const entry = tree.root.find(
      n =>
        n.props.testID === 'split-entry-appearance' &&
        typeof n.props.onPress === 'function'
    );
    expect(entry.props.accessibilityState).toEqual({ selected: true });
    // ...and back narrow, it is pushed over the list again.
    layOut(tree, 390);
    expect(tree.root.findAllByType(AppearanceSection)).toHaveLength(1);
  });

  it('shows the chosen section beside the list when wide', () => {
    const tree = renderScreen();
    expect(hasDetail(tree)).toBe(true);
    expect(tree.root.findAllByType(AccountSection)).toHaveLength(1);

    press(tree, 'appearance');
    expect(tree.root.findAllByType(AccountSection)).toHaveLength(0);
    expect(tree.root.findAllByType(AppearanceSection)).toHaveLength(1);
  });

  it('shows the Claude plugin link for this API, scrolling itself', () => {
    const tree = renderScreen();
    press(tree, 'claude');
    const [connect] = tree.root.findAllByType(McpConnectPage);
    expect(connect.props.apiUrl).toBe('http://localhost:8038');
    expect(connect.props.productName).toBe('raidr agent');
    // The section brings its own scroll view: the screen adds none around it.
    const pane = sectionScreen(tree, 'claude');
    const scrolls = pane.findAllByType(ScrollView);
    expect(scrolls).toHaveLength(1);
    // ...and its content ends clear of the bottom edge.
    const [, padding] = scrolls[0].props.contentContainerStyle;
    expect(padding.paddingBottom).toBeGreaterThanOrEqual(24);
  });

  it('shows API Keys in the detail stack in either layout', () => {
    for (const width of [1024, 390]) {
      const tree = renderScreen(width);
      press(tree, 'apiKeys');
      expect(tree.root.findAll(isApiKeys).length).toBe(1);
    }
  });

  it('opens a section’s page in the detail stack, and keeps it when rotated wide', async () => {
    const tree = renderScreen(390);
    press(tree, 'credentials');
    const add = tree.root.find(
      n =>
        n.props.testID === 'credentials-add' &&
        typeof n.props.onPress === 'function'
    );
    act(() => {
      add.props.onPress();
    });
    expect(tree.root.findAll(isFindSite)).toHaveLength(1);
    await act(async () => {});
    // Wide, the detail column is the same stack: the section, the page on it.
    mockWindow.width = 1024;
    act(() => {
      tree.update(<SettingsStack />); // the window's new size re-renders it
    });
    layOut(tree, 1024);
    await act(async () => {});
    expect(tree.root.findAll(isFindSite)).toHaveLength(1);
  });

  it('shows the section a later navigation to the tab names, when wide', async () => {
    mockWindow.width = 1024;
    let tree: ReactTestRenderer | undefined;
    act(() => {
      tree = create(<SettingsStack />);
    });
    press(tree!, 'appearance');
    await act(async () => {});
    act(() => {
      tree!.update(<SettingsStack route={{ params: { screen: 'ApiKeys' } }} />);
    });
    await act(async () => {});
    expect(tree!.root.findAll(isApiKeys).length).toBe(1);
    expect(tree!.root.findAllByType(AppearanceSection)).toHaveLength(0);
  });

  it('opens the section a navigation to the tab names, when wide', () => {
    mockWindow.width = 1024;
    let tree: ReactTestRenderer | undefined;
    act(() => {
      tree = create(
        <SettingsStack route={{ params: { screen: 'ApiKeys' } }} />
      );
    });
    expect(tree!.root.findAll(isApiKeys).length).toBe(1);
  });
});

/** The Account section, where sign-in happens. */
function render(): ReactTestRenderer {
  let tree: ReactTestRenderer | undefined;
  act(() => {
    tree = create(<AccountSection />);
  });
  return tree!;
}

describe('Account section sign-in', () => {
  beforeEach(() => {
    mockAuth.user = null;
  });

  it('is the sign-in page when signed out', () => {
    const page = render().root.findByType(LoginPage);
    expect(page.props.appName).toBe('raidr agent');
    expect(page.props.text.signInToAccount).toBe('auth.signInToAccount');
    expect(page.props.text.dontHaveAccount).toBe('auth.dontHaveAccount');
    expect(typeof page.props.onPasswordReset).toBe('function');
    expect(page.props.showGoogleSignIn).toBe(true);
    expect(page.props.showAppleSignIn).toBe(false);
  });

  it('wires the page to the auth context', async () => {
    const page = render().root.findByType(LoginPage);
    await act(async () => {
      await page.props.onEmailSignIn('a@b.c', 'pw');
      await page.props.onPasswordReset('a@b.c');
    });
    expect(mockAuth.signInWithEmail).toHaveBeenCalledWith('a@b.c', 'pw');
    expect(mockAuth.sendPasswordResetEmail).toHaveBeenCalledWith('a@b.c');
  });

  it('treats a cancelled Google sign-in as backing out, not a failure', async () => {
    const cancelled = Object.assign(new Error('Sign in cancelled'), {
      code: 'auth/user-cancelled',
    });
    mockAuth.signInWithGoogle.mockImplementationOnce(() =>
      Promise.reject(cancelled)
    );
    (trackError as jest.Mock).mockClear();
    (trackEvent as jest.Mock).mockClear();

    const page = render().root.findByType(LoginPage);
    // Rethrown untouched, so LoginView sees the cancel and stays on the form.
    await act(async () => {
      await expect(page.props.onGoogleSignIn()).rejects.toBe(cancelled);
    });
    expect(trackError).not.toHaveBeenCalled();
    expect(trackEvent).not.toHaveBeenCalledWith('signed_in_google');
  });

  it('records a Google sign-in that really failed', async () => {
    mockAuth.signInWithGoogle.mockImplementationOnce(() =>
      Promise.reject(
        Object.assign(new Error('boom'), { code: 'auth/internal-error' })
      )
    );
    (trackError as jest.Mock).mockClear();

    const page = render().root.findByType(LoginPage);
    await act(async () => {
      await expect(page.props.onGoogleSignIn()).rejects.toThrow('boom');
    });
    expect(trackError).toHaveBeenCalledWith('boom', 'google_sign_in_error');
  });

  it('shows the account, not the sign-in page, when signed in', () => {
    mockAuth.user = { uid: 'uid12345', email: 'me@x.y', displayName: 'Me' };
    const tree = render();
    expect(tree.root.findAllByType(LoginPage)).toHaveLength(0);
    expect(
      tree.root.findAll(n => n.props.testID === 'settings-sign-out').length
    ).toBeGreaterThan(0);
  });

  it('fills the wide detail without a scroll view of its own', () => {
    const tree = renderScreen();
    const pane = sectionScreen(tree, 'account');
    expect(pane.findAllByType(LoginPage)).toHaveLength(1);
    expect(pane.findAllByType(ScrollView)).toHaveLength(0);
  });
});
