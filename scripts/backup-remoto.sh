#!/usr/bin/env bash
set -euo pipefail
umask 077
: "${EPI_REMOTE:?Configurar destino}"
[[ "$EPI_REMOTE" == *:* && "$EPI_REMOTE" != /* ]]
root="$(cd "$(dirname "$0")" && pwd)"
dest="${EPI_REMOTE%/}/backups"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cd "$work"
bash "$root/backup.sh"
for item in *.dump.age *.dump.age.sha256;do
 rclone copyto --immutable "$item" "$dest/$item"
done
file=$(ls *.dump.age)
rclone cat "$dest/$file" | sha256sum | cut -d' ' -f1 >remote.sha
cut -d' ' -f1 "$file.sha256" >local.sha
cmp remote.sha local.sha
echo "Cópia cifrada conferida no destino."
