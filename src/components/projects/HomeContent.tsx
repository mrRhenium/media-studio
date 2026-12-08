"use client";

import { PlusOutlined } from "@ant-design/icons";
import { Alert, App, Button, Tag, Typography } from "antd";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import ProjectList from "@/components/projects/ProjectList";
import StorageNote from "@/components/projects/StorageNote";
import { APP_NAME } from "@/constants/app";
import { createProject } from "@/lib/storage/projects";
import { looksLikePrivateMode } from "@/lib/storage/space";

const { Title, Paragraph } = Typography;

export default function HomeContent() {
  const router = useRouter();
  const { message } = App.useApp();
  const [creating, setCreating] = useState(false);
  const [broken, setBroken] = useState(false);
  const [privateMode, setPrivateMode] = useState(false);

  const onError = useCallback(() => setBroken(true), []);

  useEffect(() => {
    void looksLikePrivateMode().then((limited) => {
      if (limited && !sessionStorage.getItem("media-studio-private-dismissed")) setPrivateMode(true);
    });
  }, []);

  async function newProject() {
    setCreating(true);
    try {
      const p = await createProject();
      router.push(`/editor?id=${p.id}`);
    } catch {
      setBroken(true);
      setCreating(false);
      message.error("Couldn't create a project. Saving may not be available here.");
    }
  }

  return (
    <div className="flex flex-col gap-6 pt-4 sm:pt-8">
      <div className="text-center">
        <Title level={1} className="!mb-2 !text-[1.7rem] !leading-tight sm:!text-4xl">
          Cut &amp;{" "}
          <span className="bg-clip-text text-transparent" style={{ backgroundImage: "var(--brand-grad-text)" }}>
            merge audio
          </span>
        </Title>
        <Paragraph type="secondary" className="!mb-3 text-base">
          Add songs, voice notes or ringtones, trim them, put them in order and join them into one file.
        </Paragraph>
        <div className="flex flex-wrap justify-center gap-2">
          {["Free", "No sign-up", "Works offline", "MP3 / WAV"].map((t) => (
            <Tag key={t} variant="filled" className="!m-0">
              {t}
            </Tag>
          ))}
        </div>
      </div>

      {broken && (
        <Alert
          type="error"
          showIcon
          title="Saving isn't available in this browser"
          description={`${APP_NAME} keeps your projects in the browser. This may be a private window or a browser with storage turned off. Try a normal window.`}
        />
      )}
      {privateMode && !broken && (
        <Alert
          type="warning"
          showIcon
          closable={{
            onClose: () => {
              sessionStorage.setItem("media-studio-private-dismissed", "1");
              setPrivateMode(false);
            },
          }}
          title="This looks like a private window"
          description="Projects may be forgotten when you close it. Use a normal window to keep your work."
        />
      )}

      <Button
        type="primary"
        size="large"
        block
        icon={<PlusOutlined />}
        loading={creating}
        disabled={broken}
        onClick={newProject}
        className="!h-14 !border-0 !text-lg !font-bold !shadow-lg"
        style={{ background: "linear-gradient(135deg, var(--brand) 0%, var(--brand-dark) 100%)", color: "var(--brand-contrast)" }}
      >
        New project
      </Button>

      <section className="flex flex-col gap-3">
        <h2 className="m-0 text-sm font-semibold uppercase tracking-wider text-muted">Your projects</h2>
        <ProjectList refreshKey={0} onError={onError} />
      </section>

      <StorageNote refreshKey={0} />
    </div>
  );
}
