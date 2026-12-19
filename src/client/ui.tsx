import { useEffect, useRef, type ReactNode } from "react";
import { ArrowUpRight, X } from "lucide-react";
import { modelCatalog, modelGroups } from "../shared/models";
export function Brand() {
  return (
    <a className="brand" href="#/">
      <img src="/mark.svg" alt="" />
      Aitar
    </a>
  );
}
export function Notice({ text, retry }: { text: string; retry?: () => void }) {
  return text ? (
    <div role="alert">
      {text} {retry && <button onClick={retry}>Retry</button>}
    </div>
  ) : null;
}
export function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = ref.current!;
    node.showModal();
    return () => node.close();
  }, []);
  return (
    <dialog ref={ref} aria-label={title} onCancel={close}>
      <header>
        <h2>{title}</h2>
        <button type="button" aria-label="Close" onClick={close}>
          <X />
        </button>
      </header>
      {children}
    </dialog>
  );
}
export function Models({ model, choose }: { model: string; choose: (value: string) => void }) {
  return (
    <select aria-label="Model" value={model} onChange={(e) => choose(e.target.value)}>
      {!model && <option value="">Auto</option>}
      {model && !modelCatalog.some((m) => m.id === model) && <option value={model}>{model}</option>}
      {modelGroups.map(({ group, options }) => (
        <optgroup key={group} label={group}>
          {options.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}
export function Horizon() {
  return (
    <svg className="horizon" aria-hidden="true" viewBox="0 0 600 660" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="#b8bcfc" />
          <stop offset=".65" stopColor="#ffe1c3" />
        </linearGradient>
        <linearGradient id="sun" x2="0" y2="1">
          <stop stopColor="#fff4b8" />
          <stop offset="1" stopColor="#ff694c" />
        </linearGradient>
      </defs>
      <path fill="url(#sky)" d="M0 0H600V660H0Z" />
      <circle cx="354" cy="271" r="146" fill="url(#sun)" />
      {["#968fd3", "#6460ae", "#393779", "#23234b"].map((color, i) => (
        <g key={color} transform={"translate(0 " + (315 + i * 60) + ")"}>
          <path fill={color} d={ridge(i) + " V400H0Z"} />
          {Array.from({ length: 24 }, (_, j) => (
            <path
              key={j}
              transform={"translate(0 " + j * 7 + ")"}
              d={ridge(i)}
              stroke="#fff"
              strokeOpacity=".23"
              fill="none"
            />
          ))}
        </g>
      ))}
    </svg>
  );
}
function ridge(i: number) {
  return i % 2 ? "M0 50Q150 132 330 26T650 0" : "M0 0Q120 -65 290 35T650 16";
}
export function Continue() {
  return (
    <>
      Continue <ArrowUpRight />
    </>
  );
}
