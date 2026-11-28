// The Bot API's client, which every Telegram script uses. It sends the token
// of the secret TELEGRAM_TOKEN, which it holds only as a handle. No error holds
// the address called, since the address holds the token.
const site = "https://api.telegram.org"

// address gives the address of a method, or with "file/" before it, of a file.
function address(path, prefix) {
  return secrets.text`${site}/${prefix}bot${secrets.get("TELEGRAM_TOKEN")}/${path}`
}

// result reads Telegram's answer to a method, and throws a refusal in its words.
function result(method, reply) {
  let answer
  try {
    answer = JSON.parse(reply.body)
  } catch (e) {
    const status = `status ${reply.status}`
    throw new Error(`Telegram answered ${method} with ${status} and no answer it could read`)
  }
  if (answer.ok) return answer.result
  throw new Error(`Telegram refused ${method}: ${answer.error_code} ${answer.description}`)
}

// call calls a method with body as JSON, and gives its result.
function call(method, body) {
  const reply = http.post(address(method, ""), { json: body, as: "text", timeout: 70 })
  return result(method, reply)
}

// upload calls a method with a form that holds a file, which may take four minutes.
function upload(method, form) {
  const reply = http.post(address(method, ""), { upload: form, as: "text", timeout: 240 })
  return result(method, reply)
}

// download gives the bytes of a file at the path getFile gives, named name.
function download(path, name) {
  const reply = http.get(address(path, "file/"), { as: "bytes", timeout: 120 })
  if (reply.status !== 200) {
    throw new Error(`Telegram answered the download of ${name} with status ${reply.status}`)
  }
  return reply.body
}

exports.call = call
exports.upload = upload
exports.download = download
