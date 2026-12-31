import { createContext, useContext } from 'react';

/** App-wide actions every play screen needs: leaving, sound and threat view. */
export const AppContext = createContext(null);

export function useApp() {
  return useContext(AppContext);
}
