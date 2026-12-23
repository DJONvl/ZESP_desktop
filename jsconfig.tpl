{
  "APP": {
    "Lang": {
      "list": [
        "en",
        "ru"
      ],
      "val": "ru"
    },
    "agent": {
      "list": [
        "Alice",
        "Bonzi",
        "Clippy",
        "F1",
        "Genie",
        "Genius",
        "Links",
        "Merlin",
        "Peedy",
        "Rocky",
        "Rover"
      ],
      "onchange": "setAgent",
      "val": "Genie"
    },
    "button_reg": {
      "label": "Обновление",
      "onClick": "checkUpdate"
    },
    "version": "dev",
    "TZ": ""
  },
  "ZIGBEE": {
    "Board": {
      "val": "custom",
      "list": [
        {"custom":{}},
        {"DGNWG05LM":{"Adapter":"zigate","Transport":"/dev/ttymxc1","Speed": "1000000"}},
        {"mts-hc-001":{"Adapter":"zboss","Transport":"/dev/ttymxc3","Speed": "250000"}},
        {"YNDX-00055(Duo)":{"Adapter":"telink","Transport":"/dev/ttyS3","Speed": "115200","zb_reset":153,"zb_boot":154,"zb_power":150}},
        {"YNDX-00510(Hub)":{"Adapter":"telink","Transport":"/dev/ttyS3","Speed": "115200","zb_reset":411,"zb_boot":412}}
      ]
    },
    "Adapter": {
      "val": "zigate",
      "list": [
        "none",
        "telink",
        "znp",
        "zigate",
        "zboss",
        "ezsp",
        "router"
      ]
    },
    "Transport": {
      "val": "/dev/ttymxc1",
      "list": [
        "COMX",
        "/dev/ttymxc1",
        "/dev/ttymxc3",
        "host:192.168.43.234:20108"
      ]
    },
    "Speed": "1000000",
    "Chanel": "11",
    "PanID": "6756",
    "ExtPanID": "DDDDDDDDDDDDDDDD",
    "Key": "01030507090B0D0F00020406080A0C0D",
    "modeRouter": "0"
  },
  "MQTT": {
    "mqttEnable": "0",
    "mqttup": "zespNew",
    "mqtt": "192.168.1.1",
    "mqttPort": "1883",
    "mqttLogin": "",
    "mqttPassw": "",
    "Home_Assistant": "0",
    "mqttDiscowery": "0",
    "DiscoweryAdr": "192.168.1.1",
    "DiscoweryPort": "1883",
    "DiscoweryPrefix": "homeassistant"
  },
  "Telegram_Bot": {
    "Enable": "0",
    "bot_token": "",
    "password": "123456",
    "chat_id": ""
  },
  "ZIGBEE2MQTT": {
    "z2m_Enable": "0",
    "internal": "1",
    "z2m_ip": "192.168.1.1",
    "z2m_port": "8090"
  },
  "Cluster": {
    "enable": "1",
    "secret": "123456",
    "role": {
      "val": "standalone",
      "list": [
        "standalone",
        "hub",
        "leaf"
      ]
    },
    "name": "",
    "priority": "100",
    "port": "8182",
    "peers": []
  },
  "BLE": {
    "enable": "1"
  },
  "Ya": {
    "ya_Enable": "0",
    "ac_id": "",
    "ac_login": "",
    "ac_pass": "",
    "button_reg": {
      "label": "Регистрация",
      "onClick": "yaRegister"
    },
    "ya_Import": "0",
    "ya_Sid": "",
    "ya_Token": "",
    "button_aut": {
      "label": "Авторизовать",
      "onClick": "qrLogin"
    }
  },
  "Weather": {
    "Weather_ApiKey": "",
    "Weather_City": ""
  },
  "HomeAssistant": {
    "ha_Enable": "0",
    "ha_ip": "192.168.1.1:8123",
    "ha_authToken": ""
  },
  "Brain": {
    "provider": {
      "val": "none",
      "list": [
        {"none": {}},
        {"opencode": {
          "url": "http://192.168.1.150:4096",
          "model": "opencode-go/qwen3.7-plus",
          "password": "",
          "agent": "",
          "reasoning_effort": "none"
        }},
        {"openai": {
          "url": "https://api.openai.com/v1/chat/completions",
          "model": "gpt-4o",
          "key": "",
          "reasoning_effort": "none"
        }},
        {"deepseek": {
          "url": "https://api.deepseek.com/v1/chat/completions",
          "model": "deepseek-flash",
          "key": "",
          "reasoning_effort": "none"
        }},
        {"ollama": {
          "url": "http://localhost:11434/v1/chat/completions",
          "model": "llama3",
          "reasoning_effort": "none"
        }}
      ]
    },
    "reasoning_effort": {
      "list": [
        "none",
        "low",
        "medium",
        "high",
        "max"
      ],
      "val": "none"
    },
    "url": "",
    "model": {
      "val": "",
      "list": []
    },
    "key": "",
    "password": "",
    "agent": "",
    "max_tokens": "500",
    "temperature": "0.3",
    "timeout": "60",
    "history": "12",
    "mcp": "0",
    "mcp_url": "",
    "system_prompt": "Ты — ассистент умного дома. Отвечай кратко. Инструменты ZESP доступны."
  },
  "Alice": {
    "Alice_Mode": {
      "val": "off",
      "list": ["off", "local", "transit", "mixed"]
    },
    "Alice_STT": { "val": "internal", "list": ["internal"] },
    "Alice_VAD": { "val": "internal", "list": ["internal"] },
    "Alice_TTS": { "val": "internal", "list": ["internal"] },
    "Alice_MusicPublic": "",
    "Alice_MusicCacheMB": "10",
    "Alice_Navidrome_URL": "",
    "Alice_Navidrome_User": "",
    "Alice_Navidrome_Password": "",
    "Alice_AudioMuse_URL": "",
    "Alice_API_Token": "",
    "Alice_ABS_URL": "",
    "Alice_ABS_Token": "",
    "Alice_ABS_Root": "",
    "Alice_Trace": "0",
    "Alice_Trace_Audio": "0",
    "Alice_ASRCapture": "0",
    "Alice_ASRDir": "",
    "Alice_ASRPCM": "0",
    "Alice_ASRDump": "0",
    "Alice_ASRDumpMB": "10",
    "Alice_FallbackSound": "",
    "Alice_TTSCapture": "0",
    "Alice_Rate_Alt_User": "",
    "Alice_Rate_Alt_Names": ""
  }
}
