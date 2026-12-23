import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import LandingPage from "../screens/landingPage";
import GlobalBar from "../navigation/GlobalBar";
import Login from "./login";

function AuthScreen() {
  const { pathname } = useLocation();
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [token, setToken] = useState<null | string>(null);

  const getToken = async () =>
    //   await fetch
     "";
useEffect(() => {
    getToken().then((result) => {
      if (result !== null && result !== "") {
        setToken(result);
        setIsAuthenticated(true);
      } else {
        setIsAuthenticated(false);
      }
    });
  }, [token]);
  return (
    <div className="flex min-h-screen flex-col">
      {pathname === "/" ? (
        <div className="overflow-x-auto">
          <GlobalBar />
        </div>
      ) : (
        <GlobalBar />
      )}
      {isAuthenticated ? <Login /> : <LandingPage />}
    </div>
  );
}

export default AuthScreen;
