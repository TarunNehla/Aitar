import { useState } from "react";
import { Globe, UsersRound, BookOpen, GitFork, SlidersHorizontal } from "lucide-react";
import { catalogue, extensionIds, type Extension, type Finding } from "../shared/extensions";
import { Modal } from "./ui";
const icons = { web: Globe, team: UsersRound, wiki: BookOpen, github: GitFork };
export function Tools({
  selected,
  change,
  disabled,
}: {
  selected: Extension[];
  change: (tools: Extension[]) => void;
  disabled?: boolean;
}) {
  const [visible, show] = useState(false);
  return (
    <div className="toolstrip">
      <button type="button" onClick={() => show(true)} disabled={disabled}>
        <SlidersHorizontal />
        Tools
      </button>
      {selected.map((id) => (
        <button
          key={id}
          type="button"
          disabled={disabled}
          onClick={() => change(selected.filter((v) => v !== id))}
        >
          {catalogue[id].label} ×
        </button>
      ))}
      {visible && (
        <Modal title="Tools & connectors" close={() => show(false)}>
          <p>
            Choose what to use for this message. Specialists see only this request. Selected sources and
            results are sent to the model and saved in this chat.
          </p>
          {extensionIds.map((id) => {
            const Glyph = icons[id];
            const on = selected.includes(id);
            return (
              <button
                key={id}
                className="tooloption"
                type="button"
                aria-pressed={on}
                onClick={() => change(on ? selected.filter((x) => x !== id) : [...selected, id])}
              >
                <Glyph />
                <span>
                  <strong>{catalogue[id].label}</strong>
                  {catalogue[id].hint}
                </span>
                <b>{on ? "On" : "Off"}</b>
              </button>
            );
          })}
          <button className="solid" type="button" onClick={() => show(false)}>
            Done
          </button>
        </Modal>
      )}
    </div>
  );
}
export function Findings({ data }: { data: unknown }) {
  if (!Array.isArray(data)) return null;
  return (
    <div className="findings">
      {(data as Finding[]).map((item, i) => (
        <details key={i}>
          <summary>
            {item.label}
            {item.links.length ? " · " + item.links.length + " sources" : ""}
          </summary>
          <p>{item.summary}</p>
          {item.links
            .filter((link) => /^https?:\/\//i.test(link.url))
            .map((link, j) => (
              <div key={j}>
                <a target="_blank" rel="noopener noreferrer" href={link.url}>
                  {link.title} ↗
                </a>
              </div>
            ))}
        </details>
      ))}
    </div>
  );
}
