"""Read a Windows client's active hot update over its packaged bundles, without modifying either tree."""
import gc
import hashlib
import json
import os
import shutil
import tempfile
from contextlib import contextmanager
from pathlib import Path, PurePosixPath

import bundle_paths


def resource_index(path):
    doc = json.loads(path.read_text(encoding='utf-8'))
    records = {}
    for rec in doc['abInfos']:
        name = rec['name']
        rel = PurePosixPath(name)
        if rel.is_absolute() or '..' in rel.parts or '\\' in name or ':' in name:
            raise ValueError(f'unsafe bundle path: {name}')
        records[name] = rec
    return doc, records


def _packaged_payload(base, name, packaged, active):
    """The December client re-indexed some unchanged bundles (including two skinpacks).

    A different bundle hash is only reusable when both lists agree on the uncompressed
    file and the actual bytes match the active list. totalSize is the download size.
    """
    size, md5 = active.get('abSize'), active.get('md5')
    if not size or not md5 or size != packaged.get('abSize') or md5 != packaged.get('md5'):
        return None
    path = bundle_paths.resolve(base, name)
    try:
        if path is None or path.stat().st_size != size:
            return None
        digest = hashlib.md5()
        with path.open('rb') as stream:
            for chunk in iter(lambda: stream.read(1024 * 1024), b''):
                digest.update(chunk)
        return path if digest.hexdigest() == md5 else None
    except OSError:
        return None


@contextmanager
def client_bundles(base, log=print):
    """The active indexes, not mtimes, select downloaded replacements. Missing updates never use stale base art.

    A temporary linked tree lets every existing job (including multiprocessing FX dependency scans) see one root.
    PlayCover, archived bundles and base-only installs retain their original paths.
    """
    base = Path(base).resolve()
    if base.parts[-3:] != ('StreamingAssets', 'AB', 'Windows'):
        yield base
        return
    hot = base.parents[2] / 'PersistentData' / 'Bundles'
    if not (hot / 'hot_update_list.json').is_file() or not (hot / 'persistent_res_list.json').is_file():
        yield base
        return
    current, active = resource_index(hot / 'hot_update_list.json')
    packaged, original = resource_index(base / 'hot_update_list.json')
    downloaded, installed = resource_index(hot / 'persistent_res_list.json')
    # The client's timestamp-prefixed version ids order releases; an old download cache cannot override a new base.
    if current['versionId'][:17] < packaged['versionId'][:17]:
        yield base
        return
    if (downloaded.get('manifestName'), downloaded.get('manifestVersion')) != (
            current.get('manifestName'), current.get('manifestVersion')):
        raise ValueError('hot update and installed resource indexes disagree')
    # The hot list names bundles without a hash; the packaged index names the file on disk.
    # An exact index key still wins. A plain name then finds that hashed row and file.
    original_logical = bundle_paths.logical_record_map(original)
    installed_logical = bundle_paths.logical_record_map(installed)
    selected, updated, missing = {}, 0, 0
    for name, rec in active.items():
        src = None
        got = bundle_paths.lookup_record(installed, installed_logical, name)
        if got is not None and got.get('hash') == rec['hash']:
            found = bundle_paths.resolve(hot, name)
            if found is not None:
                src = found
                updated += 1
        if src is None:
            got = bundle_paths.lookup_record(original, original_logical, name)
            if got is not None:
                src = (bundle_paths.resolve(base, name) if got.get('hash') == rec['hash']
                       else _packaged_payload(base, name, got, rec))
        if src is not None:
            selected[name] = src
        else:
            missing += 1
    selected['hot_update_list.json'] = hot / 'hot_update_list.json'
    log(f'client bundles: {packaged["versionId"]} + {current["versionId"]}; '
        f'{updated} downloaded, {len(selected) - 1 - updated} packaged, {missing} unavailable')
    with tempfile.TemporaryDirectory(prefix='sp-client-bundles-') as tmp:
        root = Path(tmp) / 'Windows'
        root.mkdir()
        for name, src in selected.items():
            dst = root / name
            dst.parent.mkdir(parents=True, exist_ok=True)
            try:
                dst.symlink_to(src)
            except OSError:  # Windows may disallow symlinks; a hard link or temporary copy is read identically.
                try:
                    os.link(src, dst)
                except OSError:
                    shutil.copy2(src, dst)
        try:
            yield root
        finally:
            # UnityPy reader cycles can keep handles open past export. Windows cannot
            # remove the temporary hard links until those readers have been released.
            if os.name == 'nt':
                gc.collect()
