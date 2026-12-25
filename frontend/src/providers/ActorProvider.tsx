import { createContext, type PropsWithChildren, useContext, useMemo, useState } from 'react';

export const MANAGERS = ['Nadia', 'Rafiq', 'Tania', 'Imran'];

const STORAGE_KEY = 'coldlane-manager';
const ActorContext = createContext({ actor: MANAGERS[0], setActor: (() => {}) as (name: string) => void });

/** Kept per browser tab, so two tabs can act as two different managers. */
export const ActorProvider = ({ children }: PropsWithChildren) => {
  const [actor, setName] = useState(() => sessionStorage.getItem(STORAGE_KEY) ?? MANAGERS[0]);
  const value = useMemo(
    () => ({
      actor,
      setActor: (name: string) => {
        sessionStorage.setItem(STORAGE_KEY, name);
        setName(name);
      },
    }),
    [actor],
  );
  return <ActorContext.Provider value={value}>{children}</ActorContext.Provider>;
};

export const useActor = () => useContext(ActorContext);
