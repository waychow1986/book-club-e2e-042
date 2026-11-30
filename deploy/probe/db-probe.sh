#!/usr/bin/env bash
# 依赖 db（PostgreSQL）的探测脚本。
# 平台在隔离环境中执行：没有仓库，只注入 AIDH_DEP_DB_*，结果写入 $AIDH_PROBE_RESULT。
# 只用 python3 标准库实现 PostgreSQL 启动握手与认证（SCRAM-SHA-256 / MD5 / 明文），
# 认证通过后执行一次 `select 1`。证据中不写口令。
set -euo pipefail

: "${AIDH_PROBE_RESULT:?AIDH_PROBE_RESULT 未设置}"

timeout 25 python3 -I - <<'PY' || true
import base64, hashlib, hmac, json, os, socket, ssl, struct, sys

out_path = os.environ["AIDH_PROBE_RESULT"]

def write(reachable, authenticated, evidence):
    # 没有声明约束，results 为空数组；说明写到标准错误（不含口令）
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump({"reachable": reachable, "authenticated": authenticated, "results": []}, f)
    print("probe db:", evidence, file=sys.stderr)

write(False, False, "探测未完成")

addr = os.environ.get("AIDH_DEP_DB_ADDRESS", "")
db = os.environ.get("AIDH_DEP_DB_DATABASE", "")
user = os.environ.get("AIDH_DEP_DB_USER", "")
password = os.environ.get("AIDH_DEP_DB_PASSWORD", "")
sslmode = (os.environ.get("AIDH_DEP_DB_SSLMODE", "disable") or "disable").strip().lower()

missing = [n for n, v in (("ADDRESS", addr), ("DATABASE", db), ("USER", user), ("PASSWORD", password)) if not v]
if missing:
    write(False, False, "缺少接入字段：" + "、".join(missing))
    raise SystemExit(0)

host, _, port = addr.rpartition(":")
host = host.strip("[]")

class AuthFailed(Exception):
    pass

def recv_exact(s, n):
    buf = b""
    while len(buf) < n:
        chunk = s.recv(n - len(buf))
        if not chunk:
            raise ConnectionError("连接被关闭")
        buf += chunk
    return buf

def read_msg(s):
    head = recv_exact(s, 5)
    t = head[:1]
    ln = struct.unpack("!I", head[1:])[0]
    return t, recv_exact(s, ln - 4)

def send(s, t, payload):
    s.sendall(t + struct.pack("!I", len(payload) + 4) + payload)

def error_fields(payload):
    fields = {}
    for part in payload.split(b"\x00"):
        if part:
            fields[part[:1].decode()] = part[1:].decode("utf-8", "replace")
    return fields

try:
    raw = socket.create_connection((host, int(port)), timeout=10)
except Exception as e:  # 连不上
    write(False, False, "无法连接 PostgreSQL：" + type(e).__name__)
    raise SystemExit(0)

try:
    s = raw
    if sslmode != "disable":
        raw.sendall(struct.pack("!II", 8, 80877103))
        answer = recv_exact(raw, 1)
        if answer == b"S":
            ctx = ssl.create_default_context()
            s = ctx.wrap_socket(raw, server_hostname=host)
        elif sslmode == "require":
            write(True, False, "服务端不支持 TLS，但 SSLMODE 为 require")
            raise SystemExit(0)

    params = b"user\x00" + user.encode() + b"\x00database\x00" + db.encode() + b"\x00\x00"
    s.sendall(struct.pack("!II", len(params) + 8, 196608) + params)

    client_nonce = base64.b64encode(os.urandom(18)).decode()
    client_first_bare = "n=,r=" + client_nonce
    server_sig = None

    while True:
        t, payload = read_msg(s)
        if t == b"E":
            f = error_fields(payload)
            code = f.get("C", "")
            # 28P01 口令错误，28000 无权限，3D000 数据库不存在
            if code in ("28P01", "28000", "3D000"):
                raise AuthFailed("PostgreSQL 拒绝登录，错误码 " + code)
            raise RuntimeError("PostgreSQL 返回错误，错误码 " + code)
        if t != b"R":
            continue
        kind = struct.unpack("!I", payload[:4])[0]
        if kind == 0:
            break  # AuthenticationOk
        if kind == 3:  # 明文
            send(s, b"p", password.encode() + b"\x00")
        elif kind == 5:  # MD5
            salt = payload[4:8]
            inner = hashlib.md5(password.encode() + user.encode()).hexdigest().encode()
            send(s, b"p", b"md5" + hashlib.md5(inner + salt).hexdigest().encode() + b"\x00")
        elif kind == 10:  # SASL
            mechs = payload[4:].split(b"\x00")
            if b"SCRAM-SHA-256" not in mechs:
                raise RuntimeError("服务端不支持 SCRAM-SHA-256")
            first = ("n,," + client_first_bare).encode()
            send(s, b"p", b"SCRAM-SHA-256\x00" + struct.pack("!I", len(first)) + first)
        elif kind == 11:  # SASLContinue
            server_first = payload[4:].decode()
            attrs = dict(kv.split("=", 1) for kv in server_first.split(","))
            nonce, salt, iters = attrs["r"], base64.b64decode(attrs["s"]), int(attrs["i"])
            if not nonce.startswith(client_nonce):
                raise RuntimeError("SCRAM nonce 不匹配")
            salted = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, iters)
            client_key = hmac.new(salted, b"Client Key", hashlib.sha256).digest()
            stored_key = hashlib.sha256(client_key).digest()
            without_proof = "c=biws,r=" + nonce
            auth_msg = ",".join([client_first_bare, server_first, without_proof]).encode()
            client_sig = hmac.new(stored_key, auth_msg, hashlib.sha256).digest()
            proof = bytes(a ^ b for a, b in zip(client_key, client_sig))
            server_key = hmac.new(salted, b"Server Key", hashlib.sha256).digest()
            server_sig = base64.b64encode(hmac.new(server_key, auth_msg, hashlib.sha256).digest()).decode()
            send(s, b"p", (without_proof + ",p=" + base64.b64encode(proof).decode()).encode())
        elif kind == 12:  # SASLFinal
            final = payload[4:].decode()
            if server_sig is None or final != "v=" + server_sig:
                raise RuntimeError("SCRAM 服务端签名校验失败")
        else:
            raise RuntimeError("不支持的认证方式 " + str(kind))

    # 等待 ReadyForQuery，再执行 select 1
    version = ""
    while True:
        t, payload = read_msg(s)
        if t == b"S":
            k, _, v = payload.partition(b"\x00")
            if k == b"server_version":
                version = v.rstrip(b"\x00").decode()
        if t == b"Z":
            break
    send(s, b"Q", b"select 1\x00")
    ok = False
    while True:
        t, payload = read_msg(s)
        if t == b"C":
            ok = True
        if t == b"E":
            raise RuntimeError("select 1 失败，错误码 " + error_fields(payload).get("C", ""))
        if t == b"Z":
            break
    send(s, b"X", b"")
    s.close()
    write(True, ok, "已认证并执行 select 1；server_version=" + version + "；TLS=" + ("是" if s is not raw else "否"))
except AuthFailed as e:
    write(True, False, str(e))
except SystemExit:
    raise
except Exception as e:
    write(True, False, "握手失败：" + type(e).__name__ + " " + str(e)[:120])
PY

# python 被 timeout 终止时，结果文件保持“探测未完成”（reachable=false）。
test -s "$AIDH_PROBE_RESULT"
