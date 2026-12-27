/** A file input dressed as whatever is put inside it. */
export default function FilePicker({ onFile, disabled, className, children, ...props }) {
  return (
    <label className={`file-picker ${className}`} {...props}>
      <input
        type="file"
        accept=".sl2,.bak"
        disabled={disabled}
        onChange={(event) => {
          onFile(event.target.files[0]);
          event.target.value = ''; // so picking the same file again still fires
        }}
      />
      {children}
    </label>
  );
}
