var express = require('express');
var router = express.Router();
let mongoose = require('mongoose')
let messageModel = require('../schemas/messages')
let { checkLogin } = require('../utils/authHandler.js')
let upload = require('../utils/uploadHandler')

router.get("/:userID", checkLogin, async function (req, res, next) {
    try {
        let currentUserId = req.userId
        let otherUserId = req.params.userID
        let messages = await messageModel.find({
            $or: [
                { from: currentUserId, to: otherUserId },
                { from: otherUserId, to: currentUserId }
            ]
        }).sort({ createdAt: 1 })
        res.send(messages)
    } catch (error) {
        res.status(400).send({ message: error.message })
    }
});

router.post("/", checkLogin, upload.single("file"), async function (req, res, next) {
    try {
        let currentUserId = req.userId
        let toUserId = req.body.to
        if (!toUserId || !mongoose.Types.ObjectId.isValid(toUserId)) {
            res.status(400).send({ message: "to is required" })
            return;
        }

        let messageContent
        if (req.file) {
            messageContent = {
                type: "file",
                text: `/uploads/${req.file.filename}`
            }
        } else if (req.body.text) {
            messageContent = {
                type: "text",
                text: req.body.text
            }
        } else if (req.body.filePath) {
            messageContent = {
                type: "file",
                text: req.body.filePath
            }
        } else {
            res.status(400).send({ message: "message content is required" })
            return;
        }

        let newMessage = new messageModel({
            from: currentUserId,
            to: toUserId,
            messageContent: messageContent
        })
        let result = await newMessage.save()
        res.send(result)
    } catch (error) {
        res.status(400).send({ message: error.message })
    }
});

router.get("/", checkLogin, async function (req, res, next) {
    try {
        let currentUserId = new mongoose.Types.ObjectId(req.userId)
        let latestMessages = await messageModel.aggregate([
            {
                $match: {
                    $or: [
                        { from: currentUserId },
                        { to: currentUserId }
                    ]
                }
            },
            {
                $addFields: {
                    otherUser: {
                        $cond: [
                            { $eq: ["$from", currentUserId] },
                            "$to",
                            "$from"
                        ]
                    }
                }
            },
            { $sort: { createdAt: -1 } },
            {
                $group: {
                    _id: "$otherUser",
                    lastMessage: { $first: "$$ROOT" }
                }
            },
            { $replaceRoot: { newRoot: "$lastMessage" } },
            { $sort: { createdAt: -1 } }
        ])
        res.send(latestMessages)
    } catch (error) {
        res.status(400).send({ message: error.message })
    }
});

module.exports = router
