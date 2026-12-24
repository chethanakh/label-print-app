import logo from "../../../resources/icon.png";
import { APP_NAME } from "../../shared/app-name";

export function StartupScreen({ error }: { error: string | null }) {
  return (
    <main className="flex h-screen flex-col items-center justify-center gap-6 bg-slate-100 p-6 text-center text-slate-900">
      <img src={logo} alt="Oreka Products" className="size-48" />
      <h1 className="text-2xl font-semibold">{APP_NAME}</h1>
      {error ? (
        <p role="alert" className="text-red-700">
          The app could not start: {error}
        </p>
      ) : (
        <p className="text-slate-600">Starting…</p>
      )}
    </main>
  );
}
