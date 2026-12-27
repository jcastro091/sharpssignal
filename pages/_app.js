import { AuthProvider } from "../lib/AuthContext";
import Header from "../components/Header";
import Footer from "../components/Footer";
import "../styles/globals.css";
import "../styles/brand.css";
import "../styles/pick-commerce.css";
import GA from "../components/GA";
import FunnelTracker from "../components/FunnelTracker";
import AnalyticsConsent from "../components/AnalyticsConsent";

function MyApp({ Component, pageProps }) {
  if (Component.standalone) return <Component {...pageProps} />;
  return (
    <>
      <GA />
      <FunnelTracker />
      <AuthProvider>
        <Header />
        <Component {...pageProps} />
        <Footer />
        <AnalyticsConsent />
      </AuthProvider>
    </>
  );
}

export default MyApp;
