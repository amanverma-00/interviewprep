import { Request, Response } from 'express';
import axios from 'axios';

export const getCodingStats = async (req: Request, res: Response): Promise<void> => {
    const { platform, username } = req.params;

    try {
        let apiUrl = '';
        let data: any = null;

        switch (platform) {
            case 'leetcode':
                apiUrl = `https://scraper-graphora.onrender.com/leetcode-data?username=${username}`;
                break;
            case 'gfg':
                apiUrl = `https://scraper-graphora.onrender.com/geeksforgeeks-data?username=${username}`;
                break;
            case 'codechef':
                apiUrl = `https://scraper-graphora.onrender.com/codechef-data?username=${username}`;
                break;
            case 'codeforces':
                apiUrl = `https://codeforces.com/api/user.info?handles=${username}`;
                break;
            case 'github':
                apiUrl = `https://api.github.com/users/${username}`;
                break;
            default:
                res.status(400).json({ success: false, message: 'Invalid platform' });
                return;
        }

        const isPost = platform === 'leetcode' || platform === 'gfg' || platform === 'codechef';
        const response = isPost 
            ? await axios.post(apiUrl, {}, { timeout: 15000 })
            : await axios.get(apiUrl, { timeout: 15000 });
        
        data = response.data;

        res.status(200).json({
            success: true,
            platform,
            data
        });
    } catch (error: any) {
        console.error(`[getCodingStats] Error fetching stats for ${platform}/${username}:`, error);

        const upstreamStatus = error.response?.status;
        const statusCode = upstreamStatus === 404 ? 404 : 502;
        res.status(statusCode).json({
            success: false,
            message: upstreamStatus === 404
                ? `Profile not found on ${platform}`
                : `Failed to fetch stats from ${platform}. Please try again later.`
        });
    }
};
