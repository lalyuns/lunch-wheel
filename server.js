require('dotenv').config();
const express = require('express');
const axios = require('axios');
const cors = require('cors');

const app = express();
app.use(cors()); // 允許前端呼叫
app.use(express.json());

// [新增] 設定靜態檔案資料夾，讓瀏覽器可以讀取 public 裡的 index.html
app.use(express.static('public')); 

const API_KEY = process.env.GOOGLE_MAPS_API_KEY;

// 路由：接收地址，回傳 3 家餐廳
app.get('/api/recommend', async (req, res) => {
    try {
        const userAddress = req.query.address;
        if (!userAddress) {
            return res.status(400).json({ error: '請提供地址' });
        }

        console.log(`正在搜尋地址: ${userAddress}`);

        // --- 步驟 1: Geocoding (地址 -> 經緯度) ---
        const geoUrl = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(userAddress)}&key=${API_KEY}`;
        const geoRes = await axios.get(geoUrl);
        
        if (geoRes.data.status !== 'OK') {
            throw new Error('找不到該地址，請輸入更精確的地址');
        }

        const location = geoRes.data.results[0].geometry.location; // { lat: 25.xxx, lng: 121.xxx }
        console.log(`座標: ${location.lat}, ${location.lng}`);

        // --- 步驟 2: Places Search (經緯度 -> 附近餐廳) ---
        // radius=1000 代表搜尋 1公里內
        // type=restaurant 限制為餐廳
        // opennow=true 只找營業中的
        // language=zh-TW 強制回傳中文
        const placeUrl = `https://maps.googleapis.com/maps/api/place/nearbysearch/json?location=${location.lat},${location.lng}&radius=1000&type=restaurant&opennow=true&language=zh-TW&key=${API_KEY}`;
        const placeRes = await axios.get(placeUrl);

        const results = placeRes.data.results;

        if (!results || results.length === 0) {
            return res.json({ candidates: [] }); // 沒找到餐廳
        }

        // --- 步驟 3: 過濾與隨機篩選 ---
        // 過濾：評分大於 4.0 且 評論數超過 10 則 (避免踩雷)
        const goodRestaurants = results.filter(r => r.rating >= 4.0 && r.user_ratings_total > 10);

        // 如果好餐廳不夠 3 家，就退而求其次用原本的列表
        const pool = goodRestaurants.length >= 3 ? goodRestaurants : results;

        // 洗牌算法 (Fisher-Yates Shuffle)
        for (let i = pool.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [pool[i], pool[j]] = [pool[j], pool[i]];
        }

        // 取前 3 個，並只回傳需要的欄位
        const finalThree = pool.slice(0, 3).map(r => ({
            name: r.name,
            rating: r.rating,
            address: r.vicinity // 簡短地址
        }));

        console.log('推薦結果:', finalThree);
        res.json({ candidates: finalThree });

    } catch (error) {
        console.error(error);
        res.status(500).json({ error: '伺服器發生錯誤或 API 配額不足' });
    }
});

// 啟動伺服器
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`伺服器已啟動：http://localhost:${PORT}`);
});