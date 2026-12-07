"use client";

import { DownloadOutlined, PlusSquareOutlined, ShareAltOutlined } from "@ant-design/icons";
import { Button, Modal } from "antd";
import { useEffect, useState, useSyncExternalStore } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

const isIos = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);

type Platform = "installed" | "ios" | "other";
const noopSubscribe = () => () => {};
const platformNow = (): Platform => (isStandalone() ? "installed" : isIos() ? "ios" : "other");
const platformOnServer = (): Platform => "installed"; // render nothing until the browser is known

/**
 * "Install" button for the header.
 * - Android / desktop Chrome & Edge: opens the browser's install dialog.
 * - iPhone / iPad: browsers there can't be asked to install, so it shows the Add to Home Screen steps.
 * - Hidden once the app is installed (or when the browser can't install it).
 */
export default function InstallButton() {
  const platform = useSyncExternalStore(noopSubscribe, platformNow, platformOnServer);
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [iosHelp, setIosHelp] = useState(false);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault(); // keep it for our own button
      setDeferred(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setDeferred(null);
      setInstalled(true);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const canInstall = !installed && platform !== "installed" && (platform === "ios" || deferred !== null);
  if (!canInstall) return null;

  const onClick = async () => {
    if (platform === "ios" || !deferred) {
      setIosHelp(true);
      return;
    }
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    setDeferred(null); // the browser allows one prompt per event
    if (outcome === "accepted") setInstalled(true);
  };

  return (
    <>
      <Button
        color="primary"
        variant="outlined"
        shape="round"
        icon={<DownloadOutlined />}
        onClick={onClick}
        aria-label="Install the Media Studio app"
      >
        <span className="hidden min-[380px]:inline">Install</span>
      </Button>
      <Modal
        open={iosHelp}
        onCancel={() => setIosHelp(false)}
        onOk={() => setIosHelp(false)}
        title="Install Media Studio"
        okText="Got it"
        cancelButtonProps={{ style: { display: "none" } }}
        centered
      >
        <ol className="m-0 flex list-decimal flex-col gap-3 pl-5">
          <li>
            Tap the <ShareAltOutlined /> <b>Share</b> button in Safari&apos;s toolbar.
          </li>
          <li>
            Scroll down and tap <PlusSquareOutlined /> <b>Add to Home Screen</b>.
          </li>
          <li>
            Tap <b>Add</b>. Media Studio now opens like a normal app.
          </li>
        </ol>
      </Modal>
    </>
  );
}
