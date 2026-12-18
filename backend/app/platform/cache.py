"""In-memory cache for demo-dataset results only; uploaded CSVs are never kept."""

import threading
from collections import OrderedDict
from collections.abc import Callable

_MAX = 128
_store: OrderedDict[tuple, dict] = OrderedDict()
_lock = threading.Lock()


def cached(enabled: bool, key: tuple, compute: Callable[[], dict]) -> dict:
    if not enabled:
        return compute()
    with _lock:
        if key in _store:
            _store.move_to_end(key)
            return _store[key]
    value = compute()
    with _lock:
        _store[key] = value
        if len(_store) > _MAX:
            _store.popitem(last=False)
    return value
