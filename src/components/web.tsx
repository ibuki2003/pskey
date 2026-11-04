import React, { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Alert, BackHandler, Share, ToastAndroid } from "react-native";
import Dialog from "react-native-dialog";
import { WebView, WebViewMessageEvent } from "react-native-webview";
import { ScriptsList } from "@/scriptsConfig";
import { MKTheme } from "@/theme";

export type WVRequester = (f: string) => Promise<string>;

export class WebViewRequestTimeoutError extends Error {
  constructor() {
    super("WebView request timed out");
    this.name = "WebViewRequestTimeoutError";
  }
}

interface Props {
  uri: string;
  active?: boolean;
  onBackAtRoot?: () => void;
  onShareAttachmentDone?: (error?: string) => void;
  onThemeChange: (newTheme: MKTheme) => void;
  onOpenExternalURL?: (url: string) => void;
  userScripts?: ScriptsList;
  innerKey?: string;

  innerProps?: React.ComponentProps<typeof WebView<object>>;
  innerRef?: React.RefObject<WebView<object> | null>;

  requesterRef?: React.RefObject<WVRequester | null>;
}

// just a simple minifier
export function minifyScript(script: string) {
  return script.replace(/\/\/.*$/gm, "").replace(/[ \t\r\n]+/gs, " ");
}

const BASE_SCRIPT = minifyScript(`
(() => {
  if (!window.ReactNativeWebView) return;

  window.addEventListener('load', () => {
    let value = '#000;#fff';
    const html = document.documentElement;
    const updateTheme = () => {
      const s = getComputedStyle(html);

      const [fg, bg] = [['--MI_THEME-fg', '--fg', 'color'], ['--MI_THEME-bg', '--bg', 'background-color']]
        .map(a => a.reduce((a,b) => a || s.getPropertyValue(b), void 0));
      const currentValue = fg+';'+bg;

      if (currentValue !== value) {
        value = currentValue;
        window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'theme', value }))
      }
    };
    const styleObserver = new MutationObserver(() => {
      updateTheme();
      setTimeout(updateTheme, 1000);
    });
    styleObserver.observe(html, {
      attributes: true,
      attributeFilter: ['style', 'class'],
    });
    html.addEventListener('transitionend', updateTheme);

    document.body.addEventListener('contextmenu', (e) => {
      const t = e.target;
      if (!t.classList.contains('pswp__img')) return;
      window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'pressImage', value: t.getAttribute('src') }));
    });
  });

  const itv = setInterval(() => {
    const e = document.getElementById('splash');
    if (e !== null && e.style.opacity === '0') {
      clearInterval(itv);
      window.dispatchEvent(new Event('MKReady'));
    }
  }, 10);

  if (!navigator.share) {
    navigator.share = (param) => {
      window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'share', value: param }));
    };
  };

})();

`);

// WebView が再生成されると応答が来ないため、要求は必ず打ち切る
const REQUEST_TIMEOUT_MS = 3_000;

interface WebShareAPIParam {
  // ref https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share
  url?: string;
  text?: string;
  title?: string;
  // files unhandled
}

const Web: React.FC<Props> = ({
  uri,
  active = true,
  onBackAtRoot,
  onShareAttachmentDone,
  onThemeChange,
  onOpenExternalURL,
  userScripts,

  innerKey,
  innerProps,
  innerRef,

  requesterRef,
}) => {
  const { t } = useTranslation();

  const [wvKey, refreshWv] = React.useReducer((x) => x + 1, 0);
  const requestSession = React.useMemo(
    () => ({ active: true, timeoutNotified: false }),
    [uri, innerKey, wvKey]
  );
  useEffect(() => {
    requestSession.active = true;
    return () => {
      requestSession.active = false;
    };
  }, [requestSession]);
  const canGoBack = React.useRef(false);
  const lastBackAtRoot = React.useRef<number | null>(null);

  const [DLTarget, setDLTarget] = React.useState<string | null>(null);

  const pendingRequests = React.useRef<{
    [key: string]: {
      res: (val: string) => void;
      rej: (val: string) => void;
    };
  }>({});
  useEffect(() => {
    if (!requesterRef) return;
    requesterRef.current = (f: string) => {
      return new Promise((res, rej) => {
        if (!innerRef?.current) {
          rej(new Error("WebView is not ready"));
          return;
        }
        const key = Math.random().toString(36).slice(2);
        // WebView が再生成されると応答が来ないため、必ず打ち切る
        const timer = setTimeout(() => {
          delete pendingRequests.current[key];
          const error = new WebViewRequestTimeoutError();
          console.error(error);
          if (requestSession.active && !requestSession.timeoutNotified) {
            requestSession.timeoutNotified = true;
            Alert.alert(t("errorOccurred"), error.message, [
              { text: t("close"), style: "cancel" },
              {
                text: t("reload"),
                onPress: () => {
                  if (requestSession.active) refreshWv();
                },
              },
            ]);
          }
          rej(error);
        }, REQUEST_TIMEOUT_MS);
        pendingRequests.current[key] = {
          res: (val) => {
            clearTimeout(timer);
            requestSession.timeoutNotified = false;
            res(val);
          },
          rej: (val) => {
            clearTimeout(timer);
            requestSession.timeoutNotified = false;
            rej(val);
          },
        };
        innerRef.current.injectJavaScript(`
          try {
            const v = eval(${JSON.stringify(f)});
            window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'response', key: '${key}', value: v }));
          } catch (e) {
            window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'responseError', key: '${key}', value: e.toString() }));
          }
        `);
      });
    };
  }, [innerRef, requesterRef, requestSession, t]);

  const handleBack = React.useCallback(() => {
    if (!canGoBack.current) {
      if (onBackAtRoot) {
        onBackAtRoot();
        return true;
      }
      const now = Date.now();
      if (
        lastBackAtRoot.current !== null &&
        now - lastBackAtRoot.current < 2000
      ) {
        lastBackAtRoot.current = null;
        BackHandler.exitApp();
      } else {
        lastBackAtRoot.current = now;
        ToastAndroid.show(t("pressBackAgainToExit"), ToastAndroid.SHORT);
      }
      return true;
    }
    lastBackAtRoot.current = null;
    try {
      const c = innerRef?.current;
      if (c) {
        c.goBack();
        return true;
      }
    } catch (err) {
      console.log(err);
    }
    return undefined;
  }, [innerRef, onBackAtRoot, t]);

  React.useEffect(() => {
    lastBackAtRoot.current = null;
    if (!active) return;
    const handler = BackHandler.addEventListener(
      "hardwareBackPress",
      handleBack
    );
    return () => {
      handler.remove();
    };
  }, [active, handleBack]);

  const onMsg = React.useCallback(
    (event: WebViewMessageEvent) => {
      const { type, value, ...rest } = JSON.parse(event.nativeEvent.data) as {
        type: string;
        value: unknown;
        [key: string]: unknown;
      };
      // console.log({ type, value });

      switch (type) {
        case "shareAttachmentDone": {
          const error = value as string | undefined;
          if (error)
            console.error("Failed to paste shared attachments:", error);
          onShareAttachmentDone?.(error);
          break;
        }
        case "theme": {
          const [fg, bg] = (value as string).split(";");
          onThemeChange({ foreground: fg, background: bg });
          break;
        }
        case "pressImage": {
          setDLTarget(value as string);
          break;
        }
        case "share": {
          // share API workaround
          // https://github.com/react-native-webview/react-native-webview/issues/1262#issuecomment-933315821
          const param = value as WebShareAPIParam;
          if (param.url == null && param.text == null) return;

          Share.share(
            {
              title: param.title,
              message: [param.text, param.url].filter(Boolean).join(" "), // join text and url if both exists
              url: param.url,
            },
            {
              dialogTitle: param.title,
              subject: param.title,
            }
          ).catch((e) => console.error(e));
          break;
        }

        case "response": {
          const key = rest.key as string;
          const val = typeof value === "string" ? value : JSON.stringify(value);

          if (pendingRequests.current[key]) {
            pendingRequests.current[key].res(val);
            delete pendingRequests.current[key];
          }
          break;
        }
        case "responseError": {
          const key = rest.key as string;
          const val = value as string;
          if (pendingRequests.current[key]) {
            pendingRequests.current[key].rej(val);
            delete pendingRequests.current[key];
          }
          break;
        }

        default:
          console.log("got unknown message type", type);
      }
    },
    [onThemeChange, onShareAttachmentDone, setDLTarget]
  );

  return (
    <>
      <WebView<object>
        {...innerProps}
        onNavigationStateChange={(state) => {
          canGoBack.current = state.canGoBack;
          innerProps?.onNavigationStateChange?.(state);
        }}
        ref={innerRef}
        source={{ uri }}
        key={(innerKey ?? uri) + wvKey.toString()}
        scrollEnabled={false}
        applicationNameForUserAgent="Pskey mobile" // including 'mobile' to use mobile layout
        webviewDebuggingEnabled={true}
        onRenderProcessGone={() => {
          refreshWv();
        }}
        onOpenWindow={(e) => {
          onOpenExternalURL?.(e.nativeEvent.targetUrl);
        }}
        injectedJavaScriptBeforeContentLoadedForMainFrameOnly={true}
        injectedJavaScriptBeforeContentLoaded={
          BASE_SCRIPT +
          (userScripts?.length
            ? userScripts
                .filter((s) => s.enabled)
                .map(
                  (s) =>
                    `try { eval( ${JSON.stringify(s.content)} ) } catch (e) { alert(e); }`
                )
                .join("\n")
            : "") +
          "\ntrue\n"
        }
        onMessage={onMsg}
      />
      <Dialog.Container visible={!!DLTarget}>
        <Dialog.Title>{t("download")}</Dialog.Title>
        <Dialog.Description>{t("doYouWantToDownload")}</Dialog.Description>
        <Dialog.Button label="Cancel" onPress={() => setDLTarget(null)} />
        <Dialog.Button
          label="OK"
          onPress={() => {
            innerRef?.current?.injectJavaScript(
              `(() => { const e = document.createElement('a'); e.href = ${JSON.stringify(
                DLTarget
              )}; e.download = ''; e.target = '_blank'; e.click(); })();`
            );
            setDLTarget(null);
          }}
        />
      </Dialog.Container>
    </>
  );
};

export default Web;
