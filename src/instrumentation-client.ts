import * as Sentry from '@sentry/nextjs';

const SENTRY_DSN = process.env.NEXT_PUBLIC_SENTRY_DSN;

if (SENTRY_DSN) {
    Sentry.init({
        dsn: SENTRY_DSN,

        // Capture 10% of transactions for performance monitoring
        tracesSampleRate: 0.1,

        // Session replays disabled to optimize bundle size and performance
        replaysSessionSampleRate: 0,
        replaysOnErrorSampleRate: 0,

        debug: false,

        integrations: [],

        // Third-party / environment errors that are not actionable
        ignoreErrors: [
            // iOS Safari/Chrome cancels RSC prefetch fetches mid-flight when
            // the user navigates — surfaces as a generic "Load failed" TypeError.
            'Load failed',
            // MetaMask browser extension injecting itself into every page.
            'Failed to connect to MetaMask',
            // OneSignal SW timing race: notification shown before SW is active.
            'Registration does not have an active worker',
            // iOS Safari unhandled promise rejection noise from extensions/analytics
            'Non-Error promise rejection captured with value: undefined',
            // Third-party scripts, Facebook WebView autofill, and extension TypeErrors
            "Cannot read properties of undefined (reading 'value')",
            // Third-party Monetag / ad network unhandled promise rejections
            /^he$/i,
            // Safari/WebKit throws SecurityError when storage/cookies are blocked
            // or when history API limits are exceeded by browser environment.
            'SecurityError: The operation is insecure.',
            'The operation is insecure.',
            // PKCE / OAuth verifier mismatch errors
            'code challenge does not match previously saved code verifier',
            'bad_code_verifier',
            'pkce_code_verifier_not_found',
            // WebKit/Safari IndexedDB bug: attempt to use transaction without an active one.
            'Attempt to get a record from database without an in-progress transaction',
            // OneSignal/external IndexedDB issue: transaction requested while DB connection is closing.
            "Failed to execute 'transaction' on 'IDBDatabase': The database connection is closing.",
            // WebKit/Safari IndexedDB internal database server crashes / process terminations
            'An internal error was encountered in the Indexed Database server',
            'Connection to Indexed Database server lost',
            // Chrome extension/port error injected into the page.
            'A listener indicated an asynchronous response by returning true, but the message channel closed before a response was received',
            // Safari Web Extension error injected into the page when tab closes/navigates mid-message.
            'Invalid call to runtime.sendMessage()',
            // DuckDuckGo / iOS WKWebView internal script injection postMessage timeout error.
            'WKWebView API client did not respond to this postMessage',
            // Facebook in-app browser native bridge exception
            'Error invoking postMessage: Java exception was raised during method invocation',
            // Chromium / Android WebView Web Locks callback abort on tab backgrounding/navigation
            'The provided callback is no longer runnable',
            'The provided callback is no longer runnable.',
            // Firefox undefined access token reading on transient session expiration
            'TypeError: undefined has no properties',
            // Supabase Storage upload aborted by iOS Safari (user backgrounded app / network drop).
            // Already caught and shown to the user as a toast, so this is just noise.
            'The operation was aborted.',
            'StorageUnknownError',
            // Daily listing quota & Phase 0 anti-spam limits (expected business constraints handled via modal)
            'daily_listing_limit_reached',
            'DailyLimitReachedError',
            'ERR_LONE_FOOTBALL_DAILY_LIMIT',
            'ERR_LONE_FOOTBALL_ACTIVE_LIMIT',
            'ERR_PACK_DAILY_LIMIT',
            'ERR_PACK_PER_TEMPLATE_LIMIT',
            'ERR_CARD_WORLD_DAILY_LIMIT',
            'ERR_CARD_WORLD_ACTIVE_LIMIT',
            'ERR_LISTING_BURST_LIMIT',
            'ERR_DUPLICATE_ACTIVE_SLOT',
            // Third-party / in-app WebView injected scripts syntax errors (e.g. ChatGPT Android WebView evaluateJavascript)
            "Unexpected token 'else'",
            // Safari Private Browsing / restricted storage: localStorage is null.
            // Our safeStorage wrapper prevents this, but suppress residual events from cached bundles.
            "null is not an object (evaluating 'localStorage.getItem')",
            "null is not an object (evaluating 'localStorage.setItem')",
            "null is not an object (evaluating 'localStorage.removeItem')",
        ],

        beforeSend(event) {
            const exception = event.exception?.values?.[0];
            const message = exception?.value || '';
            const type = exception?.type || '';

            // Drop PKCE/code verifier errors
            if (
                message.includes('code challenge does not match') ||
                message.includes('bad_code_verifier') ||
                message.includes('pkce_code_verifier_not_found')
            ) {
                return null;
            }

            // Drop Safari/WebKit SecurityError when storage/cookies are blocked or history limits hit
            if (
                message.includes('SecurityError: The operation is insecure') ||
                message.includes('The operation is insecure') ||
                type === 'SecurityError'
            ) {
                return null;
            }

            // Drop Safari Private Browsing localStorage-is-null TypeErrors
            if (
                message.includes("null is not an object (evaluating 'localStorage")
            ) {
                return null;
            }
            // Drop standard aborted-fetch errors
            if (
                message.includes('Failed to fetch') ||
                message.includes('AbortError') ||
                message.includes('signal is aborted') ||
                type === 'AbortError'
            ) {
                return null;
            }

            // Drop Safari/WebKit IndexedDB internal database server crashes and lost connections
            if (
                message.includes('Indexed Database server') ||
                message.includes('Indexed Database') ||
                message.includes('IndexedDB') ||
                message.includes('Connection to Indexed Database server lost')
            ) {
                return null;
            }

            // Drop unhandled rejection "he" directly if it matches
            if (message === 'he' || message === 'Error: he') {
                return null;
            }

            // Drop Facebook in-app browser bridge and navigation logger errors
            if (
                message.includes('Error invoking postMessage') ||
                message.includes('callback is no longer runnable') ||
                message.includes('navigation_performance_logger')
            ) {
                return null;
            }

            // Drop expected daily listing & anti-spam limit errors (handled by in-app ListingLimitModal)
            if (
                message.includes('daily_listing_limit_reached') ||
                message.includes('ERR_LONE_FOOTBALL_DAILY_LIMIT') ||
                message.includes('ERR_LONE_FOOTBALL_ACTIVE_LIMIT') ||
                message.includes('ERR_PACK_DAILY_LIMIT') ||
                message.includes('ERR_PACK_PER_TEMPLATE_LIMIT') ||
                message.includes('ERR_CARD_WORLD_DAILY_LIMIT') ||
                message.includes('ERR_CARD_WORLD_ACTIVE_LIMIT') ||
                message.includes('ERR_LISTING_BURST_LIMIT') ||
                message.includes('ERR_DUPLICATE_ACTIVE_SLOT') ||
                type === 'DailyLimitReachedError'
            ) {
                return null;
            }

            // Drop browser extension runtime messaging errors (e.g. Safari Web Extensions "Invalid call to runtime.sendMessage(). Tab not found.")
            if (
                message.includes('Invalid call to runtime.sendMessage') ||
                message.includes('runtime.sendMessage()')
            ) {
                return null;
            }

            const frames = event.exception?.values?.flatMap(
                (v) => v.stacktrace?.frames ?? [],
            ) ?? [];

            // Drop Facebook in-app browser bridge errors —
            // originates from app://autofill_test_android or app://navigation_performance_logger_android, not our code.
            const hasFbBridge = frames.some((f) =>
                f.filename?.includes('autofill_test_android') ||
                f.filename?.includes('navigation_performance_logger_android') ||
                f.filename?.includes('navigation_performance_logger')
            );
            if (hasFbBridge) return null;

            // Drop errors originating from browser extension injected scripts.
            // These are extension-owned stack frames, not our code.
            const hasInjectedScript = frames.some((f) =>
                f.filename?.includes('injectedScript') ||
                f.filename?.includes('safari-web-extension://') ||
                f.filename?.includes('safari-extension://') ||
                f.filename?.includes('chrome-extension://') ||
                f.filename?.includes('moz-extension://'),
            );
            if (hasInjectedScript) return null;

            // Drop third-party / in-app browser injected script syntax errors (e.g. ChatGPT Android WebView evaluateJavascript)
            if (
                message.includes("Unexpected token 'else'") ||
                (type === 'SyntaxError' &&
                    frames.length <= 1 &&
                    (frames[0]?.function === 'None' || !frames[0]?.function || frames[0]?.function === '?') &&
                    frames[0]?.lineno === 1 &&
                    !frames[0]?.filename?.includes('/_next/static/'))
            ) {
                return null;
            }

            return event;
        },
    });
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
