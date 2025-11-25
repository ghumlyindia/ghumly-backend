// controllers/tourPackageController.js
const TourPackage = require('../models/TourPackage');
const { uploadToCloudinary, deleteFromCloudinary } = require('../utils/cloudinaryUtils');

/**
 * Helper function to safely parse JSON strings from form data.
 * @param {string} jsonString - The string to parse.
 * @param {*} defaultValue - The value to return on parsing error.
 * @returns {object|Array} - The parsed object or the default value.
 */
const safeJsonParse = (jsonString, defaultValue = null) => {
    if (!jsonString) return defaultValue;
    try {
        return JSON.parse(jsonString);
    } catch (e) {
        console.error("JSON parsing error:", e);
        return defaultValue;
    }
};

const parseThemesField = (value) => {
    if (value === undefined || value === null) return [];
    if (Array.isArray(value)) {
        return value.map(v => String(v).trim()).filter(Boolean);
    }
    if (typeof value === 'string') {
        try {
            const maybeJson = JSON.parse(value);
            if (Array.isArray(maybeJson)) {
                return maybeJson.map(v => String(v).trim()).filter(Boolean);
            }
        } catch (error) {
            // not JSON, fallback to comma separated string
        }
        return value.split(',').map(v => v.trim()).filter(Boolean);
    }
    return [];
};

const mergePrimaryTheme = (primaryTheme, themes = []) => {
    if (!primaryTheme) return themes;
    if (themes.includes(primaryTheme)) return themes;
    return [primaryTheme, ...themes];
};

/**
 * @desc    Create a new tour package
 * @route   POST /api/tour-packages
 * @access  Private (Admin)
 */
const createTourPackage = async (req, res, next) => {
    try {
        const {
            title, agency, region, category, departureCity, durationDays, durationNights,
            startDate, endDate, price, minGroupSize, maxGroupSize,
            cancellationPolicy, refundPolicy, highlights, itinerary,
            inclusions, exclusions, isFeatured, featureOrder,
            accommodationDetails, status, primaryTheme, travelThemes
        } = req.body;

        // --- Validation ---
        if (!req.files || !req.files.mainImage || !req.files.mainImage[0]) {
            return res.status(400).json({ success: false, message: 'Main image is required.' });
        }

        // --- Image Uploads ---
        const mainImageResult = await uploadToCloudinary(req.files.mainImage[0], 'ghumly/tours/main');

        let galleryImageResults = [];
        if (req.files.galleryImages && req.files.galleryImages.length > 0) {
            galleryImageResults = await Promise.all(
                req.files.galleryImages.map(file => uploadToCloudinary(file, 'ghumly/tours/gallery'))
            );
        }

        // --- Data Structuring ---
        const normalizedPrimaryTheme = typeof primaryTheme === 'string' ? primaryTheme.trim() : primaryTheme;
        const normalizedThemes = mergePrimaryTheme(normalizedPrimaryTheme, parseThemesField(travelThemes));

        const newTourPackage = new TourPackage({
            title,
            agency,
            region,
            category,
            primaryTheme: normalizedPrimaryTheme,
            travelThemes: normalizedThemes,
            departureCity,
            durationDays,
            durationNights,
            startDate,
            endDate,
            price: safeJsonParse(price, {}),
            minGroupSize,
            maxGroupSize,
            cancellationPolicy,
            refundPolicy,
            highlights: highlights ? highlights.split(',').map(h => h.trim()) : [],
            itinerary: safeJsonParse(itinerary, []),
            inclusions: safeJsonParse(inclusions, {}),
            exclusions: exclusions ? exclusions.split(',').map(e => e.trim()) : [],
            mainImage: { url: mainImageResult.secure_url, publicId: mainImageResult.public_id },
            galleryImages: galleryImageResults.map(img => ({ url: img.secure_url, publicId: img.public_id })),
            isFeatured,
            featureOrder,
            accommodationDetails,
            status
        });

        const savedTourPackage = await newTourPackage.save();
        const populatedPackage = await TourPackage.findById(savedTourPackage._id)
            .populate('agency', 'name')
            .populate('region', 'name')
            .populate('category', 'categoryName');

        res.status(201).json({
            success: true,
            message: 'Tour package created successfully!',
            data: populatedPackage
        });

    } catch (error) {
        // Cleanup uploaded images on error
        // This part can be improved with a more robust transaction-like system
        next(error);
    }
};

/**
 * @desc    Get all tour packages with filtering and pagination
 * @route   GET /api/tour-packages
 * @access  Public
 */
const getAllTourPackages = async (req, res, next) => {
    try {
        const { page = 1, limit = 10, search, agency, region, category, featured, status, sort, minPrice, maxPrice, minDays, maxDays, startFrom, startTo, theme, tourTheme, primaryTheme: primaryThemeFilter } = req.query;

        const query = {};
        if (search) query.$text = { $search: search };
        if (agency) query.agency = agency;
        if (region) query.region = region;
        if (category) query.category = category;
        if (featured) query.isFeatured = featured === 'true';
        if (status) query.status = status;
        const requestedTheme = theme || tourTheme;
        if (requestedTheme) query.travelThemes = requestedTheme;
        if (primaryThemeFilter) query.primaryTheme = primaryThemeFilter;

        // Price range filter
        if (minPrice || maxPrice) {
            query['price.amount'] = {};
            if (minPrice) query['price.amount'].$gte = Number(minPrice);
            if (maxPrice) query['price.amount'].$lte = Number(maxPrice);
        }

        // Duration range filter
        if (minDays || maxDays) {
            query.durationDays = {};
            if (minDays) query.durationDays.$gte = Number(minDays);
            if (maxDays) query.durationDays.$lte = Number(maxDays);
        }

        // Start date range filter
        if (startFrom || startTo) {
            query.startDate = {};
            if (startFrom) query.startDate.$gte = new Date(startFrom);
            if (startTo) query.startDate.$lte = new Date(startTo);
        }

        // Sorting
        // Default: featured first, then custom order, then newest
        let sortSpec = { isFeatured: -1, featureOrder: 1, createdAt: -1 };
        if (sort) {
            const allowed = new Set(['price_asc','price_desc','startDate_asc','startDate_desc','created_desc']);
            if (allowed.has(sort)) {
                if (sort === 'price_asc') sortSpec = { 'price.amount': 1 };
                if (sort === 'price_desc') sortSpec = { 'price.amount': -1 };
                if (sort === 'startDate_asc') sortSpec = { startDate: 1 };
                if (sort === 'startDate_desc') sortSpec = { startDate: -1 };
                if (sort === 'created_desc') sortSpec = { createdAt: -1 };
            }
        }

        const packages = await TourPackage.find(query)
            .populate('agency', 'name cityLocation')
            .populate('region', 'name regionTag')
            .populate('category', 'categoryName')
            .sort(sortSpec)
            .limit(limit * 1)
            .skip((page - 1) * limit);

        const total = await TourPackage.countDocuments(query);

        res.status(200).json({
            success: true,
            data: packages,
            pagination: {
                total,
                page: parseInt(page),
                limit: parseInt(limit),
                totalPages: Math.ceil(total / limit)
            }
        });
    } catch (error) {
        next(error);
    }
};

/**
 * @desc    Get a single tour package by its ID
 * @route   GET /api/tour-packages/:id
 * @access  Public
 */
const getTourPackageById = async (req, res, next) => {
    try {
        const tourPackage = await TourPackage.findById(req.params.id)
            .populate('agency')
            .populate('region')
            .populate('category');

        if (!tourPackage) {
            return res.status(404).json({ success: false, message: 'Tour package not found.' });
        }

        res.status(200).json({ success: true, data: tourPackage });
    } catch (error) {
        next(error);
    }
};

/**
 * @desc    Update a tour package
 * @route   PUT /api/tour-packages/:id
 * @access  Private (Admin)
 */
const updateTourPackage = async (req, res, next) => {
    try {
        const tourPackage = await TourPackage.findById(req.params.id);
        if (!tourPackage) {
            return res.status(404).json({ success: false, message: 'Tour package not found.' });
        }

        // Simple field updates
        const updateFields = { ...req.body };
        if (updateFields.primaryTheme && typeof updateFields.primaryTheme === 'string') {
            updateFields.primaryTheme = updateFields.primaryTheme.trim();
        }

        // Complex field parsing (handle both string and already-parsed object/array cases safely)
        if (updateFields.price) {
            if (typeof updateFields.price === 'string') {
                updateFields.price = safeJsonParse(updateFields.price, tourPackage.price);
            }
        }
        if (updateFields.itinerary) {
            if (typeof updateFields.itinerary === 'string') {
                updateFields.itinerary = safeJsonParse(updateFields.itinerary, tourPackage.itinerary);
            }
        }
        if (updateFields.inclusions) {
            if (typeof updateFields.inclusions === 'string') {
                updateFields.inclusions = safeJsonParse(updateFields.inclusions, tourPackage.inclusions);
            }
        }
        if (updateFields.highlights) {
            if (Array.isArray(updateFields.highlights)) {
                // keep as-is
            } else if (typeof updateFields.highlights === 'string') {
                updateFields.highlights = updateFields.highlights
                    .split(',')
                    .map(h => h.trim())
                    .filter(Boolean);
            }
        }
        if (updateFields.exclusions) {
            if (Array.isArray(updateFields.exclusions)) {
                // keep as-is
            } else if (typeof updateFields.exclusions === 'string') {
        let updatedThemes;
        if (updateFields.travelThemes !== undefined) {
            updatedThemes = parseThemesField(updateFields.travelThemes);
        }
        if (updateFields.primaryTheme) {
            const baseThemes = updatedThemes !== undefined ? updatedThemes : [...(tourPackage.travelThemes || [])];
            updatedThemes = mergePrimaryTheme(updateFields.primaryTheme, baseThemes);
        } else if (updatedThemes !== undefined && tourPackage.primaryTheme) {
            updatedThemes = mergePrimaryTheme(tourPackage.primaryTheme, updatedThemes);
        }
        if (updatedThemes !== undefined) {
            updateFields.travelThemes = updatedThemes;
        } else {
            delete updateFields.travelThemes;
        }
                updateFields.exclusions = updateFields.exclusions
                    .split(',')
                    .map(e => e.trim())
                    .filter(Boolean);
            }
        }

        // Handle main image deletion (if requested without new upload)
        if (req.body.deleteMainImage === 'true' && req.body.mainImagePublicId) {
            try {
                await deleteFromCloudinary(req.body.mainImagePublicId);
                updateFields.mainImage = null;
            } catch (error) {
                console.error('Error deleting main image from Cloudinary:', error);
            }
        }

        // Handle gallery deletions (specific images to delete)
        if (req.body.deleteGalleryIds) {
            try {
                const deleteIds = typeof req.body.deleteGalleryIds === 'string' 
                    ? JSON.parse(req.body.deleteGalleryIds) 
                    : req.body.deleteGalleryIds;
                
                if (Array.isArray(deleteIds) && deleteIds.length > 0) {
                    // Delete from Cloudinary
                    await Promise.all(
                        deleteIds.map(publicId => 
                            deleteFromCloudinary(publicId).catch(err => {
                                console.error(`Error deleting gallery image ${publicId}:`, err);
                                return null;
                            })
                        )
                    );
                    
                    // Remove from gallery array
                    updateFields.galleryImages = tourPackage.galleryImages.filter(
                        img => !img || !img.publicId || !deleteIds.includes(img.publicId)
                    );
                }
            } catch (error) {
                console.error('Error processing gallery deletions:', error);
            }
        }

        // Image handling (upload new first, then best-effort delete old to avoid crashes)
        if (req.files) {
            if (req.files.mainImage && req.files.mainImage[0]) {
                // Upload new main image first
                const result = await uploadToCloudinary(req.files.mainImage[0], 'ghumly/tours/main');
                updateFields.mainImage = { url: result.secure_url, publicId: result.public_id };
                // Delete old main image (ignore errors)
                if (tourPackage.mainImage && tourPackage.mainImage.publicId) {
                    try {
                        await deleteFromCloudinary(tourPackage.mainImage.publicId);
                    } catch (e) {
                        console.error('Cloudinary delete error (mainImage):', e?.message || e);
                    }
                }
            }
            if (req.files.galleryImages && req.files.galleryImages.length > 0) {
                // Upload new gallery images first
                const results = await Promise.all(
                    req.files.galleryImages.map(file => uploadToCloudinary(file, 'ghumly/tours/gallery'))
                );
                const newGalleryImages = results.map(img => ({ url: img.secure_url, publicId: img.public_id }));
                
                // Merge with existing gallery (excluding deleted ones)
                const currentGallery = updateFields.galleryImages || tourPackage.galleryImages || [];
                updateFields.galleryImages = [...currentGallery, ...newGalleryImages];
            }
        }

        const updatedPackage = await TourPackage.findByIdAndUpdate(req.params.id, updateFields, { new: true, runValidators: true })
            .populate('agency', 'name')
            .populate('region', 'name')
            .populate('category', 'categoryName');

        res.status(200).json({
            success: true,
            message: 'Tour package updated successfully!',
            data: updatedPackage
        });
    } catch (error) {
        next(error);
    }
};

/**
 * @desc    Delete a tour package
 * @route   DELETE /api/tour-packages/:id
 * @access  Private (Admin)
 */
const deleteTourPackage = async (req, res, next) => {
    try {
        const tourPackage = await TourPackage.findById(req.params.id);
        if (!tourPackage) {
            return res.status(404).json({ success: false, message: 'Tour package not found.' });
        }

        // Delete all associated images from Cloudinary
        const publicIds = [
            tourPackage.mainImage.publicId,
            ...tourPackage.galleryImages.map(img => img.publicId)
        ].filter(Boolean); // Filter out any null/undefined IDs

        await Promise.all(publicIds.map(id => deleteFromCloudinary(id)));

        await TourPackage.findByIdAndDelete(req.params.id);

        res.status(200).json({ success: true, message: 'Tour package and associated images deleted successfully.' });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    createTourPackage,
    getAllTourPackages,
    getTourPackageById,
    updateTourPackage,
    deleteTourPackage
};