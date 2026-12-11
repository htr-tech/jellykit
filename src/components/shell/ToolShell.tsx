import { createContext, useContext, type ReactNode, type RefObject } from 'react';

export type ToolStatusTone = 'idle' | 'busy' | 'error' | 'success';

export interface ToolShellContextValue {
  setStatusText: (text: string) => void;
  setHeaderActions: (actions: ReactNode) => void;
  setStatus: (text: string, tone?: ToolStatusTone) => void;
  actionsSlotRef?: RefObject<HTMLDivElement | null>;
  tipSlotRef?: RefObject<HTMLDivElement | null>;
  tool?: { id: string; name?: string; cat?: string };
}

export const ToolShellContext = createContext<ToolShellContextValue>({
  setStatusText: () => undefined,
  setHeaderActions: () => undefined,
  setStatus: () => undefined,
});

export const ToolChromeContext = ToolShellContext;

export function useToolShell(): ToolShellContextValue {
  return useContext(ToolShellContext);
}
