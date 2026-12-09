interface ToggleSwitchProps {
  checked: boolean;
  onToggle: () => void;
  label: string;
}

export function ToggleSwitch({ checked, onToggle, label }: ToggleSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className="switch-btn"
      onClick={onToggle}
    >
      <span className="switch-btn__thumb" aria-hidden="true" />
    </button>
  );
}
