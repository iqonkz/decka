import type { KeyboardEventHandler, Ref } from "react";
import PhIcon from "./PhIcon";

/** Unified search input (DESIGN §4.14): 36 px high, 10 px radius, full card width, single focus ring. */
export default function SearchField({
  value,
  onChange,
  placeholder,
  ariaLabel,
  clearLabel,
  className,
  inputRef,
  onKeyDown,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  clearLabel?: string;
  className?: string;
  inputRef?: Ref<HTMLInputElement>;
  onKeyDown?: KeyboardEventHandler<HTMLInputElement>;
}) {
  return (
    <div className={className ? `search-field ${className}` : "search-field"}>
      <PhIcon name="magnifying-glass" size={16} />
      <input
        ref={inputRef}
        type="search"
        className="search-field-input"
        aria-label={ariaLabel ?? placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
      />
      {value !== "" && (
        <button
          type="button"
          className="search-field-clear"
          aria-label={clearLabel ?? placeholder ?? "Clear"}
          title={clearLabel ?? placeholder ?? "Clear"}
          onClick={() => onChange("")}
        >
          <PhIcon name="x" size={14} />
        </button>
      )}
    </div>
  );
}
