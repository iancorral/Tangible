// Se vuelve a montar en cada cambio de sección: la pantalla nueva entra con un
// fundido corto mientras el menú y el encabezado se quedan quietos.
export default function AdminTemplate({ children }: { children: React.ReactNode }) {
  return <div className="ui-page">{children}</div>;
}
