/* How the tone of each style is corrected, in dB: [below 50 Hz, around 3.6 kHz, above 8 kHz].
   Written by measuring finished songs of every style against the average of 772 number one singles (Pestana et al., AES 135, 2013).
   What a style plays decides how bright and how deep it comes out, so one setting for all of them left some sharp and others hollow. */
(function () {
  'use strict';
  window.MG.TONES = {
    "action:0": [-10, -1, 0], "action:1": [-0.5, -0.5, -1.5], "action:2": [-1, -2.5, -0.5], "action:3": [-1.5, -3, 1.5], "action:4": [-9, 0, -8], "action:5": [0, -0.5, -1.5], "action:6": [-8, -0.5, -4.5], "action:7": [-8.5, -0.5, 0], "action:8": [-1, -1.5, 0.5], "action:9": [-6.5, -1.5, -4.5], "action:10": [-9.5, 0, -1.5], "action:11": [0.5, 0, 0], "action:12": [-6, 0.5, -2.5], "action:13": [0.5, 0.5, 1.5], "action:14": [-6.5, -2.5, 0], "action:15": [0.5, -1.5, -1.5],
    "launch:0": [-8.5, -1, -4], "launch:1": [-6.5, -0.5, 0.5], "launch:2": [-8, -0.5, -5.5], "launch:3": [-10, -0.5, -5.5], "launch:4": [-0.5, -1, -0.5], "launch:5": [-6.5, -1.5, -2], "launch:6": [-5.5, -1, -3.5], "launch:7": [-0.5, -1, -2], "launch:8": [-8.5, -2, 0],
    "upbeat:0": [-8, 0.5, -2.5], "upbeat:1": [-7.5, -1.5, -4.5], "upbeat:2": [-0.5, -2.5, -3], "upbeat:3": [1.5, 0, 0], "upbeat:4": [0, 0.5, 0], "upbeat:6": [-7, 0, -1.5], "upbeat:7": [-0.5, -1.5, 0],
    "chill:0": [-6, -4, 2], "chill:1": [0.5, -5, 2], "chill:2": [-10, -2.5, -7.5], "chill:3": [-6, -0.5, -1], "chill:4": [-3, -0.5, -2], "chill:5": [-2, -2.5, -4], "chill:6": [0, 0, -0.5],
    "epic:0": [-4.5, -1, -0.5], "epic:1": [0, -0.5, 0], "epic:2": [-5.5, -1, -1.5], "epic:3": [-1.5, -4, -2.5], "epic:4": [-1, -1, 0.5], "epic:5": [-8.5, -1.5, 0], "epic:6": [-1.5, -2, 0], "epic:7": [0, 0.5, -4.5],
    "cinematic:0": [-6, -2, 0], "cinematic:1": [-0.5, 0.5, 0], "cinematic:2": [-0.5, -1.5, 0], "cinematic:3": [-5.5, -2, -8], "cinematic:4": [2, -1, 0], "cinematic:5": [-0.5, -2, -3.5], "cinematic:6": [-0.5, -2.5, 0], "cinematic:7": [-1, -0.5, 0], "cinematic:8": [0, 0.5, 0.5], "cinematic:9": [-6.5, 0, 0], "cinematic:10": [-4, 1.5, 0.5], "cinematic:11": [1.5, -2.5, -5.5], "cinematic:12": [-1.5, -5, -0.5], "cinematic:13": [1, 0.5, -3], "cinematic:14": [-5.5, 1.5, 0.5], "cinematic:15": [-4, 1, 0.5], "cinematic:16": [-4, -4, 0.5], "cinematic:18": [-0.5, 0, -2], "cinematic:19": [-6, 1, -0.5], "cinematic:20": [-1, -3.5, -5.5], "cinematic:21": [0.5, 1, -8], "cinematic:22": [-5, -0.5, 0], "cinematic:23": [-1.5, -2, -1], "cinematic:24": [-1.5, -3, -1], "cinematic:25": [-3, -0.5, 2], "cinematic:26": [-3, -2.5, 0],
    "travel:0": [-8.5, 0, -2], "travel:1": [-5.5, 0, 0], "travel:3": [-7.5, 0.5, -2.5], "travel:4": [-10, -1.5, -7], "travel:5": [0, -3, -1.5], "travel:6": [-10, -2.5, -5], "travel:7": [0, -1, 0.5], "travel:8": [2, -2.5, 0],
    "suspense:0": [-10, -0.5, 0], "suspense:1": [-9, -1, 0.5], "suspense:2": [-2, 0, 2], "suspense:3": [-4.5, -0.5, 0], "suspense:4": [0, -3, -8], "suspense:5": [0.5, -1.5, -1], "suspense:6": [-3, -3.5, -1.5], "suspense:7": [-7.5, 0, 1], "suspense:8": [0, -0.5, -0.5],
    "hiphop:0": [-10, 0.5, -4], "hiphop:1": [-6, -1.5, 0], "hiphop:2": [-8, -1, -4], "hiphop:3": [0.5, -2, 0], "hiphop:4": [-9, -0.5, -5], "hiphop:5": [-10, 0.5, -5], "hiphop:6": [-7.5, 0.5, -4.5], "hiphop:7": [-10, -4, -8],
    "afro:0": [-10, -1, 0], "afro:1": [-4.5, -2, -2], "afro:2": [-0.5, -2, 0], "afro:3": [-10, -3.5, -8], "afro:4": [-2, 0, 0], "afro:5": [-9, -0.5, 0], "afro:6": [-0.5, -3, -0.5],
    "corporate:0": [-10, -1.5, -3.5], "corporate:1": [-10, -0.5, -1], "corporate:2": [-0.5, -1.5, 0], "corporate:3": [-3.5, -0.5, -0.5], "corporate:4": [-2, -1.5, 0], "corporate:5": [-10, 0, -3.5],
    "talking:0": [-6, 0.5, -3], "talking:1": [-8.5, -4, 1.5], "talking:2": [-10, -2, -4.5], "talking:3": [-2.5, 1.5, 0], "talking:4": [0, 0.5, -0.5], "talking:5": [-0.5, -2.5, -5],
    "tech:0": [-10, -0.5, -1], "tech:1": [-4, -0.5, 0], "tech:2": [-6.5, -2, -4.5], "tech:3": [-6, -0.5, -2.5], "tech:4": [-7.5, -2, -2], "tech:5": [-8, 0, 0],
    "realestate:0": [-6, 0.5, -3.5], "realestate:1": [0.5, 0, 0], "realestate:2": [-10, 0.5, -3], "realestate:3": [-1, -3, -5], "realestate:4": [1.5, 1, 0], "realestate:5": [0.5, 1.5, 1.5],
    "wedding:0": [-1, -2, 0], "wedding:1": [-4, -5, -6], "wedding:2": [1, -0.5, 0.5], "wedding:3": [0, 0, -2], "wedding:4": [-0.5, -0.5, 0], "wedding:5": [-3.5, -0.5, -3],
    "fitness:0": [-8.5, -1.5, -5], "fitness:1": [-10, 0, -4.5], "fitness:2": [-0.5, -3, 0], "fitness:3": [-2.5, 0, -1], "fitness:4": [0, -1, -0.5], "fitness:5": [-10, 0.5, -3.5], "fitness:6": [-6, 0.5, -3.5], "fitness:7": [-8.5, 0, -2.5],
    "food:1": [1.5, 0, 0], "food:2": [0, -0.5, -0.5], "food:3": [2, -1, 1.5], "food:4": [0, -1, -1.5], "food:5": [-0.5, -0.5, -3.5], "food:6": [0, -1, 0],
    "fashion:0": [-7.5, 0, -4], "fashion:1": [-5, 0, -4.5], "fashion:2": [-8.5, 1, -4], "fashion:3": [-10, 0, -0.5], "fashion:4": [1.5, 0, 0], "fashion:5": [-5.5, 0, -1.5], "fashion:6": [-10, 0.5, -3],
    "gaming:0": [-6.5, -1, -5.5], "gaming:1": [-7, -1.5, -3.5], "gaming:2": [-10, 0.5, -6], "gaming:3": [-8.5, 0, 1], "gaming:4": [-10, -1.5, -7.5], "gaming:5": [-10, 0, -3.5], "gaming:6": [-10, -1.5, -8], "gaming:7": [-4.5, 0, -5], "gaming:8": [-0.5, -1.5, 1.5],
    "docu:0": [-4.5, 0.5, 0], "docu:1": [-1.5, -1.5, 0], "docu:2": [0, 0.5, 1.5], "docu:3": [-10, 1.5, 0], "docu:4": [-2, -4, -5.5], "docu:5": [-0.5, -5, 0], "docu:6": [-0.5, -5, -8],
    "kids:0": [2, -1, 0], "kids:1": [0, -2.5, -0.5], "kids:2": [-0.5, -3.5, -3], "kids:3": [0.5, -1.5, 0], "kids:4": [0, 1, -8], "kids:5": [-10, -2, -7], "kids:6": [-0.5, -1.5, -2],
    "podcast:0": [-1, -0.5, 0], "podcast:1": [0, 0, 1.5], "podcast:2": [0, -1, -1], "podcast:3": [0.5, 0, 0.5], "podcast:4": [-6, -0.5, 0.5], "podcast:5": [-5.5, 0, -2], "podcast:6": [-1.5, 0.5, 1.5], "podcast:7": [-0.5, -1, 0], "podcast:8": [-7, 0, -1], "podcast:9": [-1, -2, 0.5], "podcast:10": [-7.5, 0, 0], "podcast:11": [-3.5, -1, -2]
  };
})();
