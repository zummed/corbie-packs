const headers = { Authorization: secrets.get("HYPERVISOR_KEY") }
const r = http.get("https://" + input.host + "/status", { headers })
return JSON.parse(r.body)
