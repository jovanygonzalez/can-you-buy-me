/**
 * Quién ve tu perfil público: lo guarda AccountService. Con la sesión simulada
 * (solo desarrollo) no hay backend y responde lib/mock/session.
 */
import { useCallback, useEffect, useRef, useState } from "react";

import { isMockSession } from "@/lib/alias";
import { accountClient } from "@/lib/grpc";
import { logError, toAppError, type FailureKind } from "@/lib/grpc/errors";
import * as mock from "@/lib/mock/session";

async function load(): Promise<boolean> {
  if (isMockSession()) return mock.isProfilePrivate();
  return (await accountClient.getAccount({})).isProfilePrivate;
}

async function save(isPrivate: boolean): Promise<boolean> {
  if (isMockSession()) {
    mock.saveProfilePrivate(isPrivate);
    return isPrivate;
  }
  return (await accountClient.setProfileVisibility({ isPrivate }))
    .isProfilePrivate;
}

type SaveState =
  | { status: "idle" | "saving" | "saved" }
  | { status: "failed"; kind: FailureKind };

export interface SavedVisibility {
  /** Lo elegido, aunque se esté guardando; null mientras no se sabe. */
  isPrivate: boolean | null;
  /** No se pudo leer. */
  failed: boolean;
  /** Hay un reintento en curso. */
  retrying: boolean;
  retry: () => void;
  saving: SaveState;
  /** Si no se puede guardar, vuelve a lo que había. */
  choose: (isPrivate: boolean) => Promise<void>;
}

export function useProfileVisibility(): SavedVisibility {
  const [isPrivate, setIsPrivate] = useState<boolean | null>(null);
  const [failed, setFailed] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [saving, setSaving] = useState<SaveState>({ status: "idle" });
  const busy = useRef(false);

  const read = useCallback(() => {
    load()
      .then(
        (saved) => {
          setIsPrivate(saved);
          setFailed(false);
        },
        (error: unknown) => {
          logError("GetAccount", error);
          setFailed(true);
        },
      )
      .finally(() => setRetrying(false));
  }, []);
  useEffect(read, [read]);

  const retry = useCallback(() => {
    setRetrying(true);
    read();
  }, [read]);

  const choose = useCallback(
    async (next: boolean) => {
      if (busy.current || next === isPrivate) return;
      busy.current = true;
      setIsPrivate(next);
      setSaving({ status: "saving" });
      try {
        setIsPrivate(await save(next));
        setSaving({ status: "saved" });
      } catch (error) {
        logError("SetProfileVisibility", error);
        setIsPrivate(isPrivate);
        setSaving({ status: "failed", kind: toAppError(error).kind });
      }
      busy.current = false;
    },
    [isPrivate],
  );

  return { isPrivate, failed, retrying, retry, saving, choose };
}
