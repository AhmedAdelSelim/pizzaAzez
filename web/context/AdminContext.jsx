'use client';

import { createContext, useContext } from 'react';

/**
 * What the admin side menu shares with the screen open beside it: the live
 * counters, and `openMenu` for the phone drawer. Null outside the admin area.
 */
const AdminContext = createContext(null);

export const AdminProvider = AdminContext.Provider;
export const useAdmin = () => useContext(AdminContext);
