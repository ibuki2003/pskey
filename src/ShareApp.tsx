import React from "react";
import {
  Alert,
  BackHandler,
  Image,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import WebView from "react-native-webview";
import ImagedPicker from "@/ImagedPicker";
import { closeShare, useActivityActive } from "@/activityScreen";
import Web from "@/components/web";
import { useTranslation } from "@/i18n";
import { useServers } from "@/serverConfig";
import { SharedFile, pasteSharedFilesScript } from "@/shareAttachments";
import { ThemeProvider } from "@/theme";
import { useWebTheme } from "@/useWebTheme";

type ShareProps = { sharedText: string; sharedFiles?: SharedFile[] };

export default function ShareApp(props: ShareProps) {
  return (
    <SafeAreaProvider>
      <ShareContent {...props} />
    </SafeAreaProvider>
  );
}

function ShareContent({ sharedText, sharedFiles = [] }: ShareProps) {
  const { t } = useTranslation();
  const servers = useServers(null, { updateLastUsedAt: false });
  const selected = servers.selectedServer;
  const active = useActivityActive("pskeyShare");
  const { theme, isLight, setTheme } = useWebTheme(
    selected?.themeCache,
    active
  );
  const webRef = React.useRef<WebView<object>>(null);
  const [attaching, setAttaching] = React.useState(false);
  React.useEffect(() => setAttaching(false), [selected?.domain]);

  // The empty-server screen has no WebView to handle Back.
  React.useEffect(() => {
    if (!active || selected !== null) return;
    const listener = BackHandler.addEventListener("hardwareBackPress", () => {
      closeShare();
      return true;
    });
    return () => listener.remove();
  }, [active, selected]);

  const foreground = { color: theme.foreground };
  return (
    <ThemeProvider value={theme}>
      {active && (
        <StatusBar barStyle={isLight ? "dark-content" : "light-content"} />
      )}
      <SafeAreaView
        style={[styles.container, { backgroundColor: theme.background }]}
      >
        <View style={styles.toolbar}>
          <Pressable
            onPress={closeShare}
            accessibilityRole="button"
            accessibilityLabel={t("closeShare")}
            style={styles.close}
          >
            <Text style={[styles.closeText, foreground]}>×</Text>
          </Pressable>
          <Text style={foreground}>{t("shareScreen")}</Text>
          <ImagedPicker
            selectedValue={servers.selected ?? ""}
            onChange={servers.select}
            style={[
              styles.picker,
              foreground,
              { backgroundColor: theme.background },
            ]}
            items={Array.from(servers.servers.values())
              .sort((a, b) => b.lastUsedAt - a.lastUsedAt)
              .map((server) => ({
                value: server.domain,
                label: server.name,
                imageUrl: server.iconUrl,
              }))}
          />
        </View>
        {selected === null ? (
          !servers.loading && (
            <Text style={[styles.empty, foreground]}>
              {t("shareNoServers")}
            </Text>
          )
        ) : (
          <Web
            key={selected.domain}
            uri={shareURL(selected.domain, sharedText)}
            active={active}
            onBackAtRoot={closeShare}
            innerRef={webRef}
            innerProps={{ style: styles.web }}
            onShareAttachmentDone={(error) => {
              setAttaching(false);
              if (error)
                Alert.alert(t("errorOccurred"), t("shareAttachmentFailed"));
            }}
            userScripts={selected.userScripts}
            onThemeChange={(newTheme) => {
              servers.setThemeCache(selected.domain, newTheme);
              setTheme(newTheme);
            }}
          />
        )}
        {selected !== null && sharedFiles.length > 0 && (
          <View style={styles.attachments}>
            <Pressable
              accessibilityRole="button"
              disabled={attaching}
              style={({ pressed }) => [
                styles.attach,
                {
                  borderColor: theme.foreground,
                  backgroundColor: theme.background,
                  opacity: attaching ? 0.5 : pressed ? 0.7 : 1,
                },
              ]}
              onPress={() => {
                if (!webRef.current) return;
                setAttaching(true);
                webRef.current.injectJavaScript(
                  pasteSharedFilesScript(sharedFiles)
                );
              }}
            >
              <View
                pointerEvents="none"
                style={[
                  StyleSheet.absoluteFill,
                  { backgroundColor: theme.foreground, opacity: 0.06 },
                ]}
              />
              <Text style={[styles.attachLabel, foreground]}>
                {attaching
                  ? t("shareAttaching")
                  : t("shareAttach", { count: sharedFiles.length })}
              </Text>
            </Pressable>
            <ScrollView
              horizontal
              style={styles.previews}
              contentContainerStyle={styles.previewContent}
            >
              {sharedFiles
                .filter(
                  (file) => file.mimeType.startsWith("image/") && file.uri
                )
                .map((file) => (
                  <Image
                    key={file.path}
                    source={{ uri: file.uri }}
                    accessibilityLabel={file.name}
                    resizeMode="cover"
                    resizeMethod="resize"
                    style={[styles.preview, { borderColor: theme.foreground }]}
                  />
                ))}
            </ScrollView>
          </View>
        )}
      </SafeAreaView>
    </ThemeProvider>
  );
}

function shareURL(domain: string, text: string) {
  return `https://${domain}/share?text=${encodeURIComponent(text)}`;
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  toolbar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    gap: 8,
  },
  close: { padding: 10 },
  closeText: { fontSize: 26 },
  picker: { flex: 1, height: "100%" },
  web: { flex: 1 },
  empty: { padding: 20 },
  attachments: { alignSelf: "stretch" },
  previews: { flexGrow: 0 },
  previewContent: { gap: 8, paddingHorizontal: 12, paddingBottom: 12 },
  preview: { width: 140, height: 140, borderRadius: 6, borderWidth: 0.5 },
  attach: {
    minHeight: 56,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 16,
    borderTopWidth: 1,
  },
  attachLabel: { fontWeight: "600" },
});
