import { useState, useEffect, useCallback } from 'react';
import { gapi } from 'gapi-script';
import { Memory } from '../types';

// --- (OPTIONAL) ENABLE GOOGLE DRIVE MEMORY ---
// To enable long-term memory, create credentials in the Google Cloud Console
// and paste them here.
// 1. Enable the "Google Drive API".
// 2. Create an "API Key" and an "OAuth 2.0 Client ID".
// 3. Make sure your app's URL is listed in the OAuth Client's "Authorized JavaScript origins".
const GOOGLE_CLIENT_ID = ""; // 👈 PASTE YOUR GOOGLE CLIENT ID HERE
const GOOGLE_API_KEY = "";   // 👈 PASTE YOUR GOOGLE API KEY HERE
// --- END CONFIGURATION ---


const DISCOVERY_DOCS = ["https://www.googleapis.com/discovery/v1/apis/drive/v3/rest"];
const SCOPES = "https://www.googleapis.com/auth/drive.file";
const MEMORY_FILE_NAME = 'aura_memories.json';

export const useGoogleDrive = () => {
    const [isSignedIn, setIsSignedIn] = useState(false);
    const [isInitialized, setIsInitialized] = useState(false);
    const [isConfigured, setIsConfigured] = useState(true);
    const [memories, setMemories] = useState<Memory[]>([]);
    const [memoryFileId, setMemoryFileId] = useState<string | null>(null);

    const updateSigninStatus = useCallback((signedIn: boolean) => {
        setIsSignedIn(signedIn);
        if (!signedIn) {
            setMemories([]);
            setMemoryFileId(null);
        }
    }, []);

    const findOrCreateMemoryFile = useCallback(async () => {
        try {
            const response = await gapi.client.drive.files.list({
                q: `name='${MEMORY_FILE_NAME}' and 'appDataFolder' in parents`,
                fields: 'files(id, name)',
                spaces: 'appDataFolder',
            });

            if (response.result.files && response.result.files.length > 0) {
                const fileId = response.result.files[0].id;
                setMemoryFileId(fileId);
                return fileId;
            } else {
                const fileMetadata = {
                    name: MEMORY_FILE_NAME,
                    parents: ['appDataFolder'],
                };
                const fileResponse = await gapi.client.drive.files.create({
                    resource: fileMetadata,
                    fields: 'id',
                });
                const fileId = fileResponse.result.id;
                setMemoryFileId(fileId);
                return fileId;
            }
        } catch (error) {
            console.error("Error finding or creating memory file:", error);
            return null;
        }
    }, []);

    const getMemories = useCallback(async (fileId: string) => {
        if (!fileId) return;
        try {
            const response = await gapi.client.drive.files.get({
                fileId: fileId,
                alt: 'media',
            });
            const memoryData = response.body ? JSON.parse(response.body) as Memory[] : [];
            setMemories(memoryData);
        } catch (error) {
            console.error("Error fetching memories:", error);
            // If file is empty or corrupt, start with empty array
            setMemories([]);
        }
    }, []);

    useEffect(() => {
        const initClient = () => {
            const clientId = GOOGLE_CLIENT_ID;
            const apiKey = GOOGLE_API_KEY;

            if (clientId === "" || apiKey === "") {
                console.info("Google Drive memory feature is disabled. To enable it, configure API credentials in hooks/useGoogleDrive.ts.");
                setIsConfigured(false);
                setIsInitialized(true); 
                return;
            }

            gapi.client.init({
                apiKey: apiKey,
                discoveryDocs: DISCOVERY_DOCS,
            }).then(() => {
                return gapi.auth2.init({
                    clientId: clientId,
                    scope: SCOPES,
                });
            }).then(() => {
                const authInstance = gapi.auth2.getAuthInstance();
                if (authInstance) {
                    authInstance.isSignedIn.listen(updateSigninStatus);
                    updateSigninStatus(authInstance.isSignedIn.get());
                } else {
                    console.error("Google Auth instance is null after initialization. Memory feature will be disabled.");
                    setIsConfigured(false);
                }
                setIsInitialized(true);
            }).catch((error) => {
                console.error("Error initializing Google Client. Memory feature will be disabled:", error);
                setIsConfigured(false);
                setIsInitialized(true);
            });
        };

        gapi.load('client:auth2', initClient);
    }, [updateSigninStatus]);

    useEffect(() => {
        if (isSignedIn) {
            findOrCreateMemoryFile().then(fileId => {
                if(fileId) getMemories(fileId);
            });
        }
    }, [isSignedIn, findOrCreateMemoryFile, getMemories]);


    const signIn = () => {
        const authInstance = gapi.auth2.getAuthInstance();
        if (authInstance) {
            authInstance.signIn();
        } else {
            console.error("Google Auth instance is not available. Initialization may have failed.");
            alert("Could not sign in. Google services failed to load. Please check your browser console for errors and ensure you have configured your API keys correctly.");
        }
    };

    const signOut = () => {
        const authInstance = gapi.auth2.getAuthInstance();
        if (authInstance) {
            authInstance.signOut();
        } else {
            console.error("Google Auth instance is not available. Initialization may have failed.");
        }
    };

    const saveMemories = async (updatedMemories: Memory[]) => {
        if (!memoryFileId) {
            console.error("No memory file ID available to save memories.");
            return;
        }
        
        try {
            const boundary = '-------314159265358979323846';
            const delimiter = "\r\n--" + boundary + "\r\n";
            const close_delim = "\r\n--" + boundary + "--";

            const metadata = {
                'mimeType': 'application/json'
            };

            const multipartRequestBody =
                delimiter +
                'Content-Type: application/json\r\n\r\n' +
                JSON.stringify(metadata) +
                delimiter +
                'Content-Type: application/json\r\n\r\n' +
                JSON.stringify(updatedMemories) +
                close_delim;
            
            await gapi.client.request({
                'path': `/upload/drive/v3/files/${memoryFileId}`,
                'method': 'PATCH',
                'params': { 'uploadType': 'multipart' },
                'headers': {
                    'Content-Type': 'multipart/related; boundary="' + boundary + '"'
                },
                'body': multipartRequestBody
            });

            setMemories(updatedMemories); // Update local state after successful save
        } catch (error) {
            console.error("Error saving memories:", error);
        }
    };

    const deleteMemory = async (memoryId: string) => {
        const updatedMemories = memories.filter(m => m.id !== memoryId);
        await saveMemories(updatedMemories);
    };

    return { signIn, signOut, isSignedIn, isInitialized, isConfigured, memories, saveMemories, deleteMemory };
};