import { createContext, useContext, useEffect } from "react";
import { User, getGetMeQueryKey, getMe } from "@workspace/api-client-react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";

type AuthContextType = {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
};

const AuthContext = createContext<AuthContextType>({
  user: null,
  isLoading: true,
  isAuthenticated: false,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { data: user, isLoading, error } = useQuery({
    queryKey: getGetMeQueryKey(),
    queryFn: () => getMe({}),
    retry: false,
    refetchOnWindowFocus: false,
  });

  return (
    <AuthContext.Provider
      value={{
        user: user || null,
        isLoading,
        isAuthenticated: !!user && !error,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}

export function ProtectedRoute({ children, adminOnly = false, clientOnly = false }: { children: React.ReactNode; adminOnly?: boolean; clientOnly?: boolean }) {
  const { user, isLoading, isAuthenticated } = useAuth();
  const [, setLocation] = useLocation();

  const isAdminOrSub = user?.role === "admin" || user?.role === "subadmin";
  const isClient = user?.role === "client" || user?.role === "user";
  const isForbiddenRole = (adminOnly && !isAdminOrSub) || (clientOnly && !isClient);

  useEffect(() => {
    if (!isLoading) {
      if (!isAuthenticated) {
        setLocation(adminOnly ? "/admin/login" : "/login");
      } else if (isForbiddenRole) {
        setLocation(isAdminOrSub ? "/admin" : isClient ? "/account" : "/");
      }
    }
  }, [isLoading, isAuthenticated, user, setLocation, adminOnly, isAdminOrSub, isClient, isForbiddenRole]);

  if (isLoading) {
    return <div className="min-h-screen flex items-center justify-center">جاري التحميل...</div>;
  }

  if (!isAuthenticated || isForbiddenRole) {
    return null;
  }

  return <>{children}</>;
}
