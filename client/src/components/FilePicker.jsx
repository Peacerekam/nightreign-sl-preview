/** A file input dressed as whatever is put inside it. Takes saves and backups, several at once if need be. */
export default function FilePicker({ onFiles, disabled, className, children, ...props }) {
  return (
    <label className={`file-picker ${className}`} {...props}>
      <input
        type="file"
        accept=".sl2,.bak,.gz"
        multiple
        disabled={disabled}
        onChange={(event) => {
          onFiles([...event.target.files]);
          event.target.value = ''; // so picking the same file again still fires
        }}
      />
      {children}
    </label>
  );
}
