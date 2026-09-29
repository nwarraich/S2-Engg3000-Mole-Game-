#ifndef ESPNOW_MESSAGE_H
#define ESPNOW_MESSAGE_H

#include <stdint.h>

enum MsgType : uint8_t {
    MSG_WHACK = 0,
    MSG_DEADZONE = 1,
    MSG_DISTANCE = 2,
    MSG_SLOT = 3   // hub -> aggregates: "it's column `col`'s turn to ping"
};

struct EspNowMessage {
    uint8_t magic = 0xA5;
    uint8_t type;
    uint8_t col;
    uint8_t row;         // MSG_WHACK
    uint8_t isDeadzone;  // MSG_DEADZONE
    uint8_t seq;         // MSG_SLOT - monotonic counter so a slot is only acted on once
    float distance;      // MSG_DISTANCE
} __attribute__((packed));

#endif
/*#ifndef ESPNOW_MESSAGE_H
#define ESPNOW_MESSAGE_H

#include <stdint.h>

enum MsgType : uint8_t {
    MSG_WHACK = 0,
    MSG_DEADZONE = 1,
    MSG_DISTANCE = 2,
    MSG_SLOT = 3   // hub -> aggregates: "it's column `col`'s turn to ping"
};

struct EspNowMessage {
    uint8_t magic = 0xA5;
    uint8_t type;
    uint8_t col;
    uint8_t row;         // MSG_WHACK
    uint8_t isDeadzone;  // MSG_DEADZONE
    uint8_t seq;         // MSG_SLOT - monotonic counter so a slot is only acted on once
    float distance;      // MSG_DISTANCE
} __attribute__((packed));

#endif*/