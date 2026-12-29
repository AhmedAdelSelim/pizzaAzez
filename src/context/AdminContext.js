import { createContext, useContext } from 'react';

/**
 * Shared by the admin side menu and the screen beside it: `stats`,
 * `statsLoading`, `loadStats`, and `openMenu`, which is null when the menu is
 * already on screen (tablets).
 */
const AdminContext = createContext(null);

export const AdminProvider = AdminContext.Provider;
export const useAdmin = () => useContext(AdminContext);
